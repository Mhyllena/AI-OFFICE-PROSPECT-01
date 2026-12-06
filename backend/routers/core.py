"""Config pública, usuários/permissões, notificações, base de conhecimento, dashboard, mapa, integrações, Meu Escritório."""
import os
from datetime import timedelta
from typing import Any, Literal, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from lib import ai
from lib.auth import can_write, check_project, get_member, get_user, is_admin, supa_public_key
from lib.common import AGENTS, PRODUCTS, ROLES, STAGES, audit, clean, local_now, new_id, now
from lib.db import db

router = APIRouter()


@router.get("/config")
async def config():
    """Public config for the browser: only the Supabase URL + anon key (public by design). Never secrets."""
    check_project()
    if not supa_public_key():
        raise HTTPException(503, "Chave pública do Supabase ausente ou inválida.")
    return {"supabase_url": os.environ.get("SUPABASE_URL", ""), "supabase_anon_key": supa_public_key(),
            "stages": STAGES, "products": [p[0] for p in PRODUCTS]}


@router.get("/me")
async def me(m: dict = Depends(get_member)):
    return m


class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    start_office: Optional[Literal["coletivo", "particular"]] = None
    theme: Optional[Literal["light", "dark"]] = None


@router.patch("/me")
async def update_me(body: ProfileIn, m: dict = Depends(get_member)):
    upd = body.model_dump(exclude_none=True)
    await db.members.update_one({"id": m["id"]}, {"$set": upd})
    return {**m, **upd}


@router.get("/users")
async def users(user: dict = Depends(is_admin)):
    members = [clean(x) for x in await db.members.find({"ws": user["ws"]}).to_list(500)]
    invites = [clean(x) for x in await db.invites.find({"ws": user["ws"]}).to_list(500)]
    return {"members": members, "invites": invites, "roles": ROLES}


class MemberPatch(BaseModel):
    role: Optional[Literal["admin", "gestor", "colaborador", "visualizador"]] = None
    status: Optional[Literal["active", "pending", "blocked"]] = None


@router.patch("/users/{mid}")
async def patch_user(mid: str, body: MemberPatch, user: dict = Depends(is_admin)):
    upd = body.model_dump(exclude_none=True)
    if upd.get("status") == "active":
        upd["ws"] = user["ws"]  # authorizing a user = joining the admin's workspace
    if mid == user["id"] and upd.get("role", "admin") != "admin":
        raise HTTPException(400, "Você não pode remover seu próprio acesso de administrador")
    target = {"id": mid, "ws": user["ws"]}
    result = await db.members.update_one(target, {"$set": upd})
    if not result.matched_count:
        raise HTTPException(404, "Membro não encontrado neste workspace.")
    await audit(user["ws"], user, "member_update", "member", mid, str(upd))
    return clean(await db.members.find_one(target))


class InviteIn(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    role: Literal["admin", "gestor", "colaborador", "visualizador"] = "colaborador"


@router.post("/invites")
async def invite(body: InviteIn, user: dict = Depends(is_admin)):
    email = body.email.lower()
    previous = await db.invites.find_one({"email": email})
    if previous and previous["ws"] != user["ws"]:
        raise HTTPException(409, "Já existe um convite para este e-mail.")
    result = await db.invites.update_one({"email": email}, {"$set": {"email": email, "role": body.role, "ws": user["ws"], "by": user["email"], "at": now()},
                                                   "$setOnInsert": {"id": new_id()}}, upsert=True)
    if not result.matched_count:
        raise HTTPException(409, "Já existe um convite para este e-mail.")
    return {"ok": True}


@router.delete("/invites/{email}")
async def del_invite(email: str, user: dict = Depends(is_admin)):
    await db.invites.delete_one({"email": email.lower(), "ws": user["ws"]})
    return {"ok": True}


# notifications
@router.get("/notifications")
async def notifications(user: dict = Depends(get_user)):
    f = {"ws": user["ws"], "$or": [{"user_id": None}, {"user_id": user["user_id"]}]}
    items = [clean(n) for n in await db.notifications.find(f).sort("created_at", -1).to_list(40)]
    for item in items:
        item["read"] = user["user_id"] in item.pop("read_by", [])
    return {"items": items, "unread": await db.notifications.count_documents({**f, "read_by": {"$ne": user["user_id"]}})}


@router.post("/notifications/read")
async def read_all(user: dict = Depends(get_user)):
    await db.notifications.update_many(
        {"ws": user["ws"], "$or": [{"user_id": None}, {"user_id": user["user_id"]}],
         "read_by": {"$ne": user["user_id"]}}, {"$push": {"read_by": user["user_id"]}}
    )
    return {"ok": True}


# knowledge base
class KnowledgeIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    category: Literal["Produto", "Funcionalidade", "Diferencial", "Integração", "Condição comercial", "Restrição", "Argumento de venda",
                      "Objeção", "Material", "Case", "Documento"] = "Produto"
    product: str = ""
    content: str = Field(default="", max_length=20000)


@router.get("/knowledge")
async def knowledge(user: dict = Depends(get_user)):
    ws = user["ws"]
    if not await db.knowledge.count_documents({"ws": ws}):
        await db.knowledge.insert_many([{"id": new_id(), "ws": ws, "title": n, "category": "Produto", "product": n, "content": d,
                                         "created_at": now()} for n, d in PRODUCTS])
    return [clean(k) for k in await db.knowledge.find({"ws": ws}).sort("title", 1).to_list(1000)]


@router.post("/knowledge")
async def add_knowledge(body: KnowledgeIn, user: dict = Depends(can_write)):
    k = {"id": new_id(), "ws": user["ws"], **body.model_dump(), "created_at": now()}
    await db.knowledge.insert_one(k)
    return clean(k)


@router.put("/knowledge/{kid}")
async def edit_knowledge(kid: str, body: KnowledgeIn, user: dict = Depends(can_write)):
    await db.knowledge.update_one({"id": kid, "ws": user["ws"]}, {"$set": body.model_dump()})
    return clean(await db.knowledge.find_one({"id": kid}))


@router.delete("/knowledge/{kid}")
async def del_knowledge(kid: str, user: dict = Depends(can_write)):
    await db.knowledge.delete_one({"id": kid, "ws": user["ws"]})
    return {"ok": True}


# dashboard (only real CRM data)
@router.get("/dashboard")
async def dashboard(user: dict = Depends(get_user)):
    ws = user["ws"]
    groups = await db.groups.find({"ws": ws, "archived": False}, {"_id": 0, "stage": 1, "brands": 1, "opportunities": 1, "hq": 1}).to_list(5000)
    dealers = await db.dealerships.find({"ws": ws}, {"_id": 0, "uf": 1, "city": 1, "brand": 1}).to_list(10000)
    by_stage = {s: 0 for s in STAGES}
    for g in groups:
        by_stage[g.get("stage") or "Novo lead"] = by_stage.get(g.get("stage") or "Novo lead", 0) + 1
    opp: dict[str, int] = {}
    for g in groups:
        for o in g.get("opportunities", []):
            opp[o.get("product", "?")] = opp.get(o.get("product", "?"), 0) + 1
    geo: dict[str, int] = {}
    for d in dealers:
        if d.get("uf"):
            geo[d["uf"]] = geo.get(d["uf"], 0) + 1
    nows = local_now().strftime("%Y-%m-%dT%H:%M")
    open_ = {"status": {"$nin": ["Concluído", "Cancelada"]}}
    closed = by_stage.get("Contrato fechado", 0)
    agent_acts = await db.tasks.aggregate([{"$match": {"ws": ws, "agent_id": {"$ne": None}}}, {"$group": {"_id": {"a": "$agent_id", "s": "$status"}, "n": {"$sum": 1}}}]).to_list(500)
    return {
        "groups": len(groups), "dealerships": len(dealers),
        "brands": len({b.lower() for g in groups for b in g.get("brands", [])} | {(d.get("brand") or "").lower() for d in dealers if d.get("brand")}),
        "contacts": await db.contacts.count_documents({"ws": ws}),
        "active_leads": sum(v for k, v in by_stage.items() if k not in ("Contrato fechado", "Sem interesse")),
        "by_stage": by_stage,
        "presentations_scheduled": by_stage["Apresentação agendada"] + await db.tasks.count_documents({"ws": ws, "type": "presentation", **open_}),
        "presentations_done": by_stage["Apresentação realizada"],
        "proposals_sent": await db.proposals.count_documents({"ws": ws, "status": {"$in": ["Enviada", "Em negociação", "Aceita", "Recusada"]}}),
        "negotiations": by_stage["Em negociação"] + by_stage["Aguardando decisão"],
        "closed": closed, "conversion": round(100 * closed / len(groups), 1) if groups else 0,
        "followups_pending": await db.tasks.count_documents({"ws": ws, "type": "followup", **open_}),
        "tasks_overdue": await db.tasks.count_documents({"ws": ws, "due": {"$ne": None, "$lt": nows}, **open_}),
        "tasks_open": await db.tasks.count_documents({"ws": ws, **open_}),
        "opportunities_by_product": opp, "geo": geo,
        "agent_activity": [{"agent_id": a["_id"]["a"], "status": a["_id"]["s"], "n": a["n"]} for a in agent_acts],
        "ai_calls_24h": await db.ai_usage.count_documents({"ws": ws, "at": {"$gte": now() - timedelta(days=1)}}),
    }


# integrations
INTEGRATIONS = [
    ("ai", "Provedor de IA configurado", "Chat, agentes, estruturação de pesquisas, abordagens"),
    ("web_search", "Pesquisa web Tavily", "Pesquisa empresarial real na internet"),
    ("tavily", "Tavily", "Pesquisa web complementar"),
    ("supabase", "Supabase Auth", "Login, cadastro, confirmação de e-mail e recuperação de senha"),
    ("database", "PostgreSQL (Supabase)", "Persistência do CRM, tarefas, conversas e arquivos"),
    ("geocoding", "OpenStreetMap Nominatim", "Coordenadas verificáveis das concessionárias"),
    ("openai", "OpenAI", "Provedor alternativo com chave própria"),
    ("claude", "Anthropic Claude", "Provedor alternativo com chave própria"),
    ("ollama", "Ollama local", "Somente execução local no seu computador; não acessível pelo servidor remoto"),
    ("n8n", "n8n", "Automação via webhook"),
    ("trello", "Trello", "Quadros de tarefas"),
    ("gcal", "Google Calendar", "Agenda"),
    ("outlook", "Microsoft Outlook", "Agenda e e-mail"),
    ("whatsapp", "WhatsApp Business", "Envio oficial de mensagens"),
    ("email", "E-mail transacional", "Notificações por e-mail"),
    ("image_gen", "Geração de imagens", "Artes e cards por IA"),
    ("transcription", "Transcrição de áudio", "Áudios de tratativas"),
]


async def _test(key: str) -> tuple[str, str]:
    try:
        if key == "ai":
            out = await ai.ask("Teste.", "Responda apenas: OK", kind="integration_test")
            return ("ok", f"Resposta: {out[:40]}") if out else ("erro", "Resposta vazia")
        if key == "web_search":
            r = await ai.grounded_search("Qual é o site oficial da Fenabrave?")
            return ("ok", f"{len(r['sources'])} fontes") if r["text"] else ("erro", "Sem resposta")
        if key == "tavily":
            result = await ai.tavily_search("Fenabrave", max_results=1)
            return "ok", f"{len(result['sources'])} fonte"
        if key == "supabase":
            async with httpx.AsyncClient(timeout=15) as c:
                r = await c.get(os.environ.get("SUPABASE_URL", "").rstrip("/") + "/auth/v1/settings", headers={"apikey": supa_public_key()})
            return ("ok", "Auth respondendo") if r.status_code == 200 else ("erro", f"HTTP {r.status_code}")
        if key == "database":
            pool = await db.connection()
            await pool.fetchval("SELECT 1")
            return "ok", "PostgreSQL respondendo"
        if key == "geocoding":
            async with httpx.AsyncClient(timeout=15, headers={"User-Agent": "DU-AI-Office-Prospect/1.0"}) as c:
                r = await c.get("https://nominatim.openstreetmap.org/search", params={"q": "Curitiba, PR, Brasil", "format": "json", "limit": 1})
            return ("ok", "Respondendo") if r.status_code == 200 and r.json() else ("erro", f"HTTP {r.status_code}")
        if key == "openai":
            return "pendente", "Requer seleção explícita do provedor e autorização de geração em nuvem"
        if key == "ollama":
            async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
                response = await client.get(f"{ai.ollama_url()}/api/tags")
                response.raise_for_status()
            model = os.environ.get("OLLAMA_MODEL", "qwen2.5:3b")
            available = any(item.get("name") == model for item in response.json().get("models", []))
            return ("ok", "Modelo instalado") if available else ("pendente", "Modelo configurado ausente")
        if key == "n8n":
            return ("configurado", "Webhook definido") if os.environ.get("N8N_WEBHOOK_URL") else ("pendente", "Defina N8N_WEBHOOK_URL")
        return "pendente", "Credenciais/OAuth ainda não configurados"
    except ai.AIError as exc:
        return "erro", str(exc)
    except Exception as exc:
        return "erro", f"Integração indisponível ({type(exc).__name__})"


@router.get("/integrations")
async def integrations(user: dict = Depends(get_user)):
    last = {x["key"]: x for x in await db.integration_tests.find({"ws": user["ws"]}).to_list(100)}
    return [{"key": k, "name": n, "purpose": p, "status": last.get(k, {}).get("status", "não testado"),
             "detail": last.get(k, {}).get("detail", ""), "tested_at": last.get(k, {}).get("at")} for k, n, p in INTEGRATIONS]


@router.post("/integrations/{key}/test")
async def test_integration(key: str, user: dict = Depends(can_write)):
    if key not in {k for k, _, _ in INTEGRATIONS}:
        raise HTTPException(404, "Integração desconhecida")
    status, detail = await _test(key)
    doc = {"ws": user["ws"], "key": key, "status": status, "detail": detail, "at": now()}
    await db.integration_tests.update_one({"ws": user["ws"], "key": key}, {"$set": doc}, upsert=True)
    return clean(doc)


@router.get("/agents/catalog")
async def agents_catalog():
    return AGENTS


# Meu Escritório (personal 3D office) — private per authenticated user
class MyOfficeIn(BaseModel):
    avatar: dict[str, Any] = {}
    room: dict[str, Any] = {}
    items: list[dict[str, Any]] = Field(default=[], max_length=300)
    lighting: dict[str, Any] = {}
    preset: str = "lovable"
    saved: list[dict[str, Any]] = Field(default=[], max_length=20)
    created: bool = True


@router.get("/my-office")
async def get_my_office(m: dict = Depends(get_user)):
    doc = await db.my_office.find_one({"user_id": m["user_id"]})
    return clean(doc) if doc else {"created": False}


@router.put("/my-office")
async def put_my_office(body: MyOfficeIn, m: dict = Depends(get_user)):
    data = body.model_dump()
    if len(str(data)) > 400_000:
        raise HTTPException(413, "Configuração muito grande")
    await db.my_office.update_one({"user_id": m["user_id"]}, {"$set": {**data, "user_id": m["user_id"], "updated_at": now()}}, upsert=True)
    return {"ok": True}

