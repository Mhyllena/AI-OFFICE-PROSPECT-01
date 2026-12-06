"""Supabase Auth verification (token checked against Supabase) + workspace membership/roles in PostgreSQL."""
import os
import time

import httpx
from fastapi import Depends, Header, HTTPException

from lib.common import ADMIN_EMAILS, MAIN_WS, new_id, now, clean
from lib.db import connect_options, db

_cache: dict[str, tuple[float, dict]] = {}


def supa_url() -> str:
    return os.environ.get("SUPABASE_URL", "").rstrip("/")


def supa_public_key() -> str:
    key = os.environ.get("SUPABASE_PUBLISHABLE_KEY") or os.environ.get("SUPABASE_ANON_KEY", "")
    if key.startswith("sb_publishable_"):
        return key
    if key:
        import jwt
        try:
            if jwt.decode(key, options={"verify_signature": False}).get("role") == "anon":
                return key
        except jwt.InvalidTokenError:
            pass
    return ""


def check_project() -> None:
    try:
        connect_options()
    except (RuntimeError, ValueError):
        raise HTTPException(503, "Supabase Auth e PostgreSQL precisam apontar para o novo projeto.") from None


async def _verify(token: str) -> dict:
    hit = _cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.get(f"{supa_url()}/auth/v1/user",
                        headers={"apikey": supa_public_key(), "Authorization": f"Bearer {token}"})
    except httpx.RequestError:
        raise HTTPException(503, "Supabase Auth indisponível.") from None
    if r.status_code != 200:
        raise HTTPException(401, "Sessão inválida ou expirada")
    u = r.json()
    if len(_cache) > 500:
        _cache.clear()
    _cache[token] = (time.time() + 300, u)
    return u


async def get_member(authorization: str = Header(default="")) -> dict:
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Autenticação necessária")
    check_project()
    await db.connection()
    u = await _verify(authorization[7:].strip())
    email = (u.get("email") or "").lower()
    m = await db.members.find_one({"user_id": u["id"]})
    if not m or m["status"] == "pending":
        confirmed = bool(u.get("email_confirmed_at"))
        invited = await db.invites.find_one({"email": email}) if confirmed and email else None
        is_admin = confirmed and email in ADMIN_EMAILS
        if m and (invited or is_admin):
            scope = {"user_id": u["id"], "status": "pending", "ws": f"ws-{u['id']}"}
            await db.members.update_one(scope, {"$set": {
                "ws": MAIN_WS if is_admin else invited["ws"],
                "role": "admin" if is_admin else invited["role"], "status": "active",
            }})
        m = {"id": new_id(), "user_id": u["id"], "email": email,
             "name": (u.get("user_metadata") or {}).get("name") or email.split("@")[0],
             "ws": MAIN_WS if is_admin else (invited or {}).get("ws", f"ws-{u['id']}"),
             "role": "admin" if is_admin else (invited or {}).get("role", "colaborador"),
             "status": "active" if (is_admin or invited) else "pending",
             "created_at": now(), "start_office": "coletivo"}
        await db.members.update_one({"user_id": u["id"]}, {"$set": {}, "$setOnInsert": m}, upsert=True)
        m = await db.members.find_one({"user_id": u["id"]})
    m = clean(m)
    m["email_confirmed"] = bool(u.get("email_confirmed_at"))
    return m


async def get_user(m: dict = Depends(get_member)) -> dict:
    """Active member of a workspace — required for any commercial data."""
    if m.get("status") != "active" or not m.get("email_confirmed"):
        raise HTTPException(403, "Acesso pendente de autorização do administrador do workspace")
    return m


def require(*roles: str):
    async def dep(m: dict = Depends(get_user)) -> dict:
        if m["role"] not in roles:
            raise HTTPException(403, "Permissão insuficiente")
        return m
    return dep


can_write = require("admin", "gestor", "colaborador")
is_admin = require("admin")
