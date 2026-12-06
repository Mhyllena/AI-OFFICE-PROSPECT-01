"""CRM comercial: grupos, concessionárias, contatos, histórico, pipeline, mapa, busca global, ResumoCRM."""
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from lib import ai
from lib.auth import can_write, get_user, require
from lib.common import STAGES, add_history, audit, clean, new_id, now, slug
from lib.db import db

router = APIRouter()
can_delete = require("admin", "gestor")

GROUP_EDITABLE = {"name", "trade_name", "legal_name", "controller_group", "cnpj", "founders", "partners", "founded", "website",
                  "hq", "phone", "whatsapp", "email", "linkedin", "segments", "brands", "official_unit_count", "companies",
                  "technologies", "opportunities", "pending", "stage", "owner", "products_interest", "notes", "archived",
                  "logo_url", "approaches_notes", "next_steps", "validated_fields"}
DEALER_EDITABLE = {"name", "brand", "segment", "cnpj", "kind", "address", "city", "uf", "cep", "phone", "whatsapp", "email",
                   "website", "stage", "logo_url", "validation", "lat", "lng", "geo_precision", "notes", "validated_fields"}
CONTACT_EDITABLE = {"name", "role", "company", "department", "linkedin", "email", "phone", "validation", "dealership_id", "notes"}


class GroupIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    website: Optional[str] = None
    stage: str = "Novo lead"
    brands: list[str] = []
    notes: str = ""


class Patch(BaseModel):
    data: dict[str, Any]


class DealerIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    brand: Optional[str] = None
    segment: Optional[str] = None
    city: Optional[str] = None
    uf: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    role: Optional[str] = None
    department: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    linkedin: Optional[str] = None
    dealership_id: Optional[str] = None


class HistoryIn(BaseModel):
    group_id: Optional[str] = None
    dealership_id: Optional[str] = None
    kind: str = "interaction"
    date: Optional[str] = None
    channel: Optional[str] = None
    contact_name: Optional[str] = None
    contact_role: Optional[str] = None
    summary: str = Field(min_length=1, max_length=4000)
    relevant: Optional[str] = None
    status: Optional[str] = None
    pending: Optional[str] = None
    next_step: Optional[str] = None
    followup: Optional[str] = None


class AnalyzeIn(BaseModel):
    group_id: Optional[str] = None
    text: str = ""
    file_ids: list[str] = []


async def _group(ws: str, gid: str) -> dict:
    g = await db.groups.find_one({"id": gid, "ws": ws})
    if not g:
        raise HTTPException(404, "Grupo não encontrado")
    return g


@router.get("/crm/stages")
async def stages():
    return STAGES


@router.get("/groups")
async def list_groups(q: str = "", stage: str = "", brand: str = "", uf: str = "", product: str = "", owner: str = "",
                      archived: bool = False, user: dict = Depends(get_user)):
    f: dict = {"ws": user["ws"], "archived": archived}
    if q:
        f["$or"] = [{"name": {"$regex": q, "$options": "i"}}, {"brands": {"$regex": q, "$options": "i"}}]
    if stage:
        f["stage"] = stage
    if brand:
        f["brands"] = {"$regex": f"^{brand}$", "$options": "i"}
    if uf:
        f["hq.uf"] = uf
    if product:
        f["$or"] = [{"products_interest": product}, {"opportunities.product": product}]
    if owner:
        f["owner"] = owner
    groups = [clean(g) for g in await db.groups.find(f, {"_id": 0}).sort("updated_at", -1).to_list(500)]
    counts = {c["_id"]: c["n"] for c in await db.dealerships.aggregate([{"$match": {"ws": user["ws"]}}, {"$group": {"_id": "$group_id", "n": {"$sum": 1}}}]).to_list(1000)}
    people = {c["_id"]: c["n"] for c in await db.contacts.aggregate([{"$match": {"ws": user["ws"]}}, {"$group": {"_id": "$group_id", "n": {"$sum": 1}}}]).to_list(1000)}
    for g in groups:
        g["dealer_count"] = counts.get(g["id"], 0)
        g["contact_count"] = people.get(g["id"], 0)
    return groups


@router.post("/groups")
async def create_group(body: GroupIn, user: dict = Depends(can_write)):
    key = slug(body.name)
    if await db.groups.find_one({"ws": user["ws"], "slug": key}):
        raise HTTPException(409, "Já existe um grupo com esse nome")
    g = {"id": new_id(), "ws": user["ws"], "slug": key, "aliases": [], **body.model_dump(), "hq": {}, "technologies": [],
         "opportunities": [], "pending": [], "segments": [], "founders": [], "partners": [], "companies": [],
         "owner": user["email"], "products_interest": [], "archived": False, "validated_fields": [], "logo_url": None,
         "created_at": now(), "updated_at": now()}
    await db.groups.insert_one(g)
    await add_history(user["ws"], g["id"], "created", "Lead cadastrado manualmente", user)
    return clean(g)


@router.get("/groups/{gid}")
async def get_group(gid: str, user: dict = Depends(get_user)):
    g = clean(await _group(user["ws"], gid))
    ws = user["ws"]
    g["dealerships"] = [clean(d) for d in await db.dealerships.find({"ws": ws, "group_id": gid}).sort("name", 1).to_list(500)]
    g["contacts"] = [clean(c) for c in await db.contacts.find({"ws": ws, "group_id": gid}).sort("name", 1).to_list(500)]
    g["history"] = [clean(h) for h in await db.history.find({"ws": ws, "group_id": gid}).sort("created_at", -1).to_list(300)]
    g["tasks"] = [clean(t) for t in await db.tasks.find({"ws": ws, "group_id": gid}).sort("created_at", -1).to_list(200)]
    g["proposals"] = [clean(p) for p in await db.proposals.find({"ws": ws, "group_id": gid}, {"versions": 0}).to_list(100)]
    g["approaches"] = [clean(a) for a in await db.approaches.find({"ws": ws, "group_id": gid}).sort("created_at", -1).to_list(100)]
    g["materials"] = [clean(m) for m in await db.materials.find({"ws": ws, "group_ids": gid}).to_list(100)]
    return g


@router.patch("/groups/{gid}")
async def patch_group(gid: str, body: Patch, user: dict = Depends(can_write)):
    g = await _group(user["ws"], gid)
    upd = {k: v for k, v in body.data.items() if k in GROUP_EDITABLE}
    if "stage" in upd and upd["stage"] not in STAGES:
        raise HTTPException(400, "Etapa inválida")
    if "logo_url" in upd:
        upd["logo_source"] = "manual"
    # every manually edited field becomes "validated" and is preserved by future research
    manual = [k for k in upd if k not in ("stage", "archived", "notes", "validated_fields", "owner")]
    if manual:
        upd["validated_fields"] = list(set(g.get("validated_fields", []) + manual + upd.get("validated_fields", [])))
    upd["updated_at"] = now()
    await db.groups.update_one({"id": gid}, {"$set": upd})
    if "stage" in upd and upd["stage"] != g.get("stage"):
        await add_history(user["ws"], gid, "status_change", f"Etapa alterada: {g.get('stage')} → {upd['stage']}", user)
    if "archived" in upd:
        await add_history(user["ws"], gid, "archive", "Lead arquivado" if upd["archived"] else "Lead reativado", user)
    await audit(user["ws"], user, "update", "group", gid, ",".join(upd.keys()))
    return clean(await db.groups.find_one({"id": gid}))


@router.delete("/groups/{gid}")
async def delete_group(gid: str, user: dict = Depends(can_delete)):
    await _group(user["ws"], gid)
    ws = user["ws"]
    await db.groups.delete_one({"id": gid, "ws": ws})
    await audit(ws, user, "delete", "group", gid)
    return {"ok": True}


@router.post("/groups/{gid}/dealerships")
async def add_dealer(gid: str, body: DealerIn, user: dict = Depends(can_write)):
    await _group(user["ws"], gid)
    d = {"id": new_id(), "ws": user["ws"], "group_id": gid, "slug": slug(body.name + " " + (body.city or "")), **body.model_dump(),
         "uf": (body.uf or "").upper() or None, "stage": "Novo lead", "validation": "confirmado", "validated_fields": list(body.model_dump(exclude_none=True).keys()),
         "geo_precision": "cidade" if body.city else ("estado" if body.uf else None), "created_at": now(), "updated_at": now()}
    await db.dealerships.insert_one(d)
    await add_history(user["ws"], gid, "dealership", f"Concessionária adicionada: {body.name}", user, dealership_id=d["id"])
    return clean(d)


@router.get("/dealerships")
async def list_dealers(user: dict = Depends(get_user)):
    ds = [clean(d) for d in await db.dealerships.find({"ws": user["ws"]}).to_list(3000)]
    groups = {g["id"]: g for g in await db.groups.find({"ws": user["ws"]}, {"_id": 0, "id": 1, "name": 1, "logo_url": 1, "stage": 1}).to_list(1000)}
    for d in ds:
        g = groups.get(d["group_id"], {})
        d["group_name"], d["group_logo"], d["group_stage"] = g.get("name"), g.get("logo_url"), g.get("stage")
    return ds


@router.get("/dealerships/{did}")
async def get_dealer(did: str, user: dict = Depends(get_user)):
    d = clean(await db.dealerships.find_one({"id": did, "ws": user["ws"]}))
    if not d:
        raise HTTPException(404, "Concessionária não encontrada")
    g = await db.groups.find_one({"id": d["group_id"], "ws": user["ws"]}, {"_id": 0, "id": 1, "name": 1, "logo_url": 1})
    d["group"] = g
    d["contacts"] = [clean(c) for c in await db.contacts.find({"ws": user["ws"], "group_id": d["group_id"], "dealership_id": did}).to_list(200)]
    d["history"] = [clean(h) for h in await db.history.find({"ws": user["ws"], "dealership_id": did}).sort("created_at", -1).to_list(200)]
    d["tasks"] = [clean(t) for t in await db.tasks.find({"ws": user["ws"], "dealership_id": did}).to_list(200)]
    d["proposals"] = [clean(p) for p in await db.proposals.find({"ws": user["ws"], "dealership_ids": did}, {"versions": 0}).to_list(50)]
    return d


@router.patch("/dealerships/{did}")
async def patch_dealer(did: str, body: Patch, user: dict = Depends(can_write)):
    d = await db.dealerships.find_one({"id": did, "ws": user["ws"]})
    if not d:
        raise HTTPException(404, "Concessionária não encontrada")
    upd = {k: v for k, v in body.data.items() if k in DEALER_EDITABLE}
    if "stage" in upd and upd["stage"] not in STAGES:
        raise HTTPException(400, "Etapa inválida")
    upd["validated_fields"] = list(set(d.get("validated_fields", []) + [k for k in upd if k not in ("stage",)]))
    upd["updated_at"] = now()
    await db.dealerships.update_one({"id": did}, {"$set": upd})
    if "stage" in upd and upd["stage"] != d.get("stage"):
        await add_history(user["ws"], d["group_id"], "status_change", f"{d['name']}: {d.get('stage')} → {upd['stage']}", user, dealership_id=did)
    return clean(await db.dealerships.find_one({"id": did}))


@router.delete("/dealerships/{did}")
async def delete_dealer(did: str, user: dict = Depends(can_delete)):
    r = await db.dealerships.delete_one({"id": did, "ws": user["ws"]})
    await audit(user["ws"], user, "delete", "dealership", did)
    return {"ok": r.deleted_count == 1}


@router.post("/groups/{gid}/contacts")
async def add_contact(gid: str, body: ContactIn, user: dict = Depends(can_write)):
    await _group(user["ws"], gid)
    c = {"id": new_id(), "ws": user["ws"], "group_id": gid, "slug": slug(body.name), **body.model_dump(), "validation": "confirmado", "created_at": now()}
    await db.contacts.insert_one(c)
    return clean(c)


@router.patch("/contacts/{cid}")
async def patch_contact(cid: str, body: Patch, user: dict = Depends(can_write)):
    upd = {k: v for k, v in body.data.items() if k in CONTACT_EDITABLE}
    r = await db.contacts.update_one({"id": cid, "ws": user["ws"]}, {"$set": upd})
    if not r.matched_count:
        raise HTTPException(404, "Contato não encontrado")
    return clean(await db.contacts.find_one({"id": cid}))


@router.delete("/contacts/{cid}")
async def delete_contact(cid: str, user: dict = Depends(can_delete)):
    await db.contacts.delete_one({"id": cid, "ws": user["ws"]})
    return {"ok": True}


@router.get("/contacts")
async def list_contacts(q: str = "", user: dict = Depends(get_user)):
    f: dict = {"ws": user["ws"]}
    if q:
        f["$or"] = [{"name": {"$regex": q, "$options": "i"}}, {"role": {"$regex": q, "$options": "i"}}]
    return [clean(c) for c in await db.contacts.find(f).to_list(1000)]


@router.post("/history")
async def create_history(body: HistoryIn, user: dict = Depends(can_write)):
    data = body.model_dump()
    gid, kind, summary = data.pop("group_id"), data.pop("kind"), data.pop("summary")
    if gid:
        await _group(user["ws"], gid)
    h = await add_history(user["ws"], gid, kind, summary, user, **data)
    if gid and body.status and body.status in STAGES:
        g = await db.groups.find_one({"id": gid})
        if g.get("stage") != body.status:
            await db.groups.update_one({"id": gid}, {"$set": {"stage": body.status, "updated_at": now()}})
            await add_history(user["ws"], gid, "status_change", f"Etapa alterada: {g.get('stage')} → {body.status}", user)
    return h


@router.delete("/history/{hid}")
async def delete_history(hid: str, user: dict = Depends(can_delete)):
    await db.history.delete_one({"id": hid, "ws": user["ws"]})
    return {"ok": True}


async def files_for_ai(ws: str, file_ids: list[str]) -> list[dict]:
    from routers.files import temp_file  # local import avoids a cycle
    return [f for f in [await temp_file(ws, fid) for fid in file_ids] if f]


@router.post("/history/analyze")
async def analyze_history(body: AnalyzeIn, user: dict = Depends(can_write)):
    """Organizes a raw interaction (text, WhatsApp/LinkedIn prints, e-mails, documents) for review before saving."""
    ai.check_rate(user["user_id"])
    ctx = ""
    if body.group_id:
        g = await _group(user["ws"], body.group_id)
        ctx = f"Lead: {g['name']} (etapa atual: {g.get('stage')})."
    files = await files_for_ai(user["ws"], body.file_ids)
    try:
        return await ai.ask_json(
            "Você organiza tratativas comerciais para o histórico do CRM.",
            f"{ctx}\nEtapas válidas: {STAGES}\nConteúdo da tratativa (texto e/ou anexos):\n{body.text[:15000]}\n\n"
            "Retorne JSON {date (AAAA-MM-DD ou null), channel, contact_name, contact_role, summary, relevant, status (uma etapa válida ou null), "
            "pending, next_step, followup (sugestão de follow-up curta)}. Não invente dados ausentes: use null.",
            user["ws"], files, kind="history_analyze")
    except ai.AIError as e:
        raise HTTPException(502, str(e))


@router.post("/groups/{gid}/crm-summary")
async def crm_summary(gid: str, user: dict = Depends(get_user)):
    g = await _group(user["ws"], gid)
    hist = await db.history.find({"ws": user["ws"], "group_id": gid}).sort("created_at", -1).to_list(15)
    lines = "\n".join(f"{h.get('date')} [{h.get('channel') or h['kind']}] {h['summary']} | próximo: {h.get('next_step') or '-'}" for h in hist)
    try:
        text = await ai.ask("Você escreve resumos curtos de atualização para colar manualmente no CRM externo.",
                            f"Lead: {g['name']} — etapa: {g.get('stage')}\nHistórico recente:\n{lines or 'sem histórico'}\n\n"
                            "Escreva no máximo 6 linhas: status atual, última tratativa, pendências e próximo passo com data, se houver. Sem enfeites.",
                            user["ws"], kind="crm-summary")
    except ai.AIError as e:
        raise HTTPException(502, str(e))
    return {"summary": text}


@router.get("/search")
async def global_search(q: str, user: dict = Depends(get_user)):
    rx = {"$regex": q, "$options": "i"}
    ws = user["ws"]
    return {
        "groups": [clean(g) for g in await db.groups.find({"ws": ws, "$or": [{"name": rx}, {"brands": rx}, {"cnpj": rx}]}, {"_id": 0, "id": 1, "name": 1, "stage": 1, "logo_url": 1}).to_list(10)],
        "dealerships": [clean(d) for d in await db.dealerships.find({"ws": ws, "$or": [{"name": rx}, {"city": rx}, {"brand": rx}]}, {"_id": 0, "id": 1, "name": 1, "city": 1, "uf": 1, "group_id": 1}).to_list(10)],
        "contacts": [clean(c) for c in await db.contacts.find({"ws": ws, "$or": [{"name": rx}, {"role": rx}]}, {"_id": 0, "id": 1, "name": 1, "role": 1, "group_id": 1}).to_list(10)],
        "tasks": [clean(t) for t in await db.tasks.find({"ws": ws, "$or": [{"title": rx}, {"instruction": rx}]}, {"_id": 0, "id": 1, "title": 1, "status": 1}).to_list(10)],
    }
