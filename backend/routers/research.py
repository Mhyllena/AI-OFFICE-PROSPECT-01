"""Pesquisa empresarial inteligente: web real (Tavily) → JSON validado → CRM."""
import asyncio
import ipaddress
import logging
import socket
import unicodedata
import re
from datetime import timedelta
from typing import Literal, Optional
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError

from lib import ai
from lib.auth import can_write, get_user
from lib.common import AGENT_BY_ID, add_history, audit, clean, new_id, notify, now, slug
from lib.db import db

router = APIRouter()
log = logging.getLogger("research")
Val = Literal["confirmado", "pendente"]
UFS = {"AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"}


# ---------- validated schema of a research result ----------
class RDealer(BaseModel):
    name: str
    brand: Optional[str] = None
    segment: Optional[Literal["carros", "motos", "caminhões", "máquinas", "outro"]] = None
    cnpj: Optional[str] = None
    kind: Optional[Literal["matriz", "filial"]] = None
    address: Optional[str] = None
    city: Optional[str] = None
    uf: Optional[str] = None
    cep: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    validation: Val = "pendente"
    source_url: Optional[str] = None


class RPerson(BaseModel):
    name: str
    role: Optional[str] = None
    company: Optional[str] = None
    department: Optional[str] = None
    linkedin: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    validation: Val = "pendente"
    source_url: Optional[str] = None


class RTech(BaseModel):
    category: str
    name: str
    validation: Val = "pendente"
    source_url: Optional[str] = None


class ROpp(BaseModel):
    product: str
    reason: str


class RGroup(BaseModel):
    name: str
    trade_name: Optional[str] = None
    legal_name: Optional[str] = None
    controller_group: Optional[str] = None
    cnpj: Optional[str] = None
    founders: list[str] = []
    partners: list[str] = []
    founded: Optional[str] = None
    website: Optional[str] = None
    hq_address: Optional[str] = None
    hq_city: Optional[str] = None
    hq_uf: Optional[str] = None
    hq_cep: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    email: Optional[str] = None
    linkedin: Optional[str] = None
    segments: list[str] = []
    brands: list[str] = []
    official_unit_count: Optional[int] = None
    companies: list[str] = []


class ResearchResult(BaseModel):
    group: RGroup
    dealerships: list[RDealer] = []
    people: list[RPerson] = []
    technologies: list[RTech] = []
    opportunities: list[ROpp] = []
    pending: list[str] = []
    divergences: list[str] = []
    answer: str = ""


class ResearchIn(BaseModel):
    query: str = Field(min_length=2, max_length=600)
    focus: list[Literal["grupo", "concessionarias", "gestores", "contatos", "matriz", "tecnologias"]] = []
    save: bool = True
    force: bool = False
    agent_id: str = "bruno"


class ResearchJob(BaseModel):
    id: str
    query: str
    focus: list[str]
    status: str
    steps: list[dict]
    sources: list[dict] = []
    result: Optional[dict] = None
    group_id: Optional[str] = None
    merge: Optional[dict] = None
    error: Optional[str] = None
    agent_id: str
    task_id: Optional[str] = None


SCHEMA_HINT = ResearchResult.model_json_schema()


def _norm_uf(v: str | None) -> str | None:
    v = (v or "").strip().upper()
    return v if v in UFS else None


async def find_logo(site: str | None) -> tuple[str | None, str]:
    """Official logo from the institutional site: og:logo/og:image or <img> marked as logo. Never a favicon."""
    if not site:
        return None, "sem site"
    if not site.startswith("http"):
        site = "https://" + site
    try:
        async with asyncio.timeout(15):
            async with httpx.AsyncClient(timeout=6, trust_env=False) as client:
                for _ in range(4):
                    page = httpx.URL(site)
                    if page.scheme not in {"http", "https"} or page.userinfo or page.port not in {None, 80, 443}:
                        return None, "endereço de site inválido"
                    addresses = await asyncio.get_running_loop().getaddrinfo(page.host, page.port, type=socket.SOCK_STREAM)
                    public_ip = next((row[4][0] for row in addresses if ipaddress.ip_address(row[4][0]).is_global), None)
                    if public_ip is None:
                        return None, "endereço público indisponível"
                    async with client.stream("GET", page.copy_with(host=public_ip),
                                             headers={"Host": page.host, "User-Agent": "AI-Office-Prospect/1.0"},
                                             extensions={"sni_hostname": page.host}) as response:
                        if response.is_redirect and response.headers.get("Location"):
                            site = urljoin(site, response.headers["Location"])
                            continue
                        response.raise_for_status()
                        body = bytearray()
                        async for chunk in response.aiter_bytes():
                            body.extend(chunk[:400000 - len(body)])
                            if len(body) >= 400000:
                                break
                        html = body.decode(response.encoding or "utf-8", errors="replace")
                        break
                else:
                    return None, "redirecionamentos em excesso"
    except (OSError, TimeoutError, httpx.HTTPError, ValueError, LookupError):
        return None, "site inacessível"
    cands = []
    for m in re.finditer(r"<img[^>]+>", html, re.I):
        tag = m.group(0)
        if re.search(r"logo|marca|brand", tag, re.I):
            src = re.search(r'(?:src|data-src)=["\']([^"\']+)', tag, re.I)
            if src and not re.search(r"favicon|\.ico", src.group(1), re.I):
                cands.append(src.group(1))
    og = re.search(r'<meta[^>]+property=["\']og:logo["\'][^>]+content=["\']([^"\']+)', html, re.I)
    if og:
        cands.insert(0, og.group(1))
    if not cands:
        og = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', html, re.I)
        if og and re.search(r"logo", og.group(1), re.I):
            cands.append(og.group(1))
    if not cands:
        return None, "logotipo não identificado no site"
    logo = urljoin(site, cands[0])
    if urlparse(logo).scheme not in {"https", "http"}:
        return None, "URL de imagem inválida"
    return logo, "site oficial"



def _verified_value(value, evidence):
    if not isinstance(value, str) or not value.strip():
        return False

    def normalize(text):
        plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().casefold()
        return " ".join(plain.split())

    return normalize(value) in normalize(evidence)


def _ground_records(result, texts, sources):
    lines = "\n".join(texts).splitlines()
    evidence = "\n".join(lines)
    if not _verified_value(result.group.name, evidence):
        raise ai.AIError("O nome do grupo retornado não consta nas evidências encontradas.")
    for key, value in result.group.model_dump().items():
        if key == "name" or value is None:
            continue
        if isinstance(value, list):
            setattr(result.group, key, [item for item in value if _verified_value(item, evidence)])
        elif not isinstance(value, str) or not _verified_value(value, evidence):
            setattr(result.group, key, None)
            result.pending.append(f"Grupo: {key} sem evidência literal")
    source_urls = {source["url"] for source in sources}
    for field in ("dealerships", "people", "technologies"):
        verified = []
        records = getattr(result, field)
        for item in records:
            if item.source_url not in source_urls:
                continue
            excerpt = "\n".join(line for line in lines if line.endswith(f"({item.source_url})"))
            if not _verified_value(item.name, excerpt):
                continue
            for key, value in item.model_dump().items():
                if key not in {"name", "validation", "source_url"} and value and not _verified_value(value, excerpt):
                    if type(item).model_fields[key].default is None:
                        setattr(item, key, None)
                    item.validation = "pendente"
            verified.append(item)
        if len(verified) < len(records):
            result.pending.append(f"{field}: registros sem fonte verificável foram descartados")
        setattr(result, field, verified)

_last_geo = [0.0]


async def geocode(address: str | None, city: str | None, uf: str | None) -> dict:
    """OpenStreetMap Nominatim. Only stores coordinates when the full address resolves; otherwise city/state presence."""
    if not (city and uf):
        return {"geo_precision": "estado" if uf else None}
    if not address:
        return {"geo_precision": "cidade"}
    wait = 1.1 - (asyncio.get_event_loop().time() - _last_geo[0])
    if wait > 0:
        await asyncio.sleep(wait)
    _last_geo[0] = asyncio.get_event_loop().time()
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "DU-AI-Office-Prospect/1.0"}) as c:
            r = await c.get("https://nominatim.openstreetmap.org/search",
                            params={"q": f"{address}, {city}, {uf}, Brasil", "format": "json", "limit": 1, "countrycodes": "br"})
        d = r.json()
        if d:
            return {"lat": float(d[0]["lat"]), "lng": float(d[0]["lon"]), "geo_precision": "endereço", "geo_source": "OpenStreetMap"}
    except Exception:
        pass
    return {"geo_precision": "cidade"}


async def merge_into_crm(ws: str, res: ResearchResult, user: dict) -> dict:
    """Creates or complements the group (no duplicates), keeps manually validated fields, links units and people."""
    g = res.group
    key = slug(g.name)
    existing = await db.groups.find_one({"ws": ws, "$or": [{"slug": key}, {"aliases": key}]})
    fields = {"trade_name": g.trade_name, "legal_name": g.legal_name, "controller_group": g.controller_group, "cnpj": g.cnpj,
              "founders": g.founders, "partners": g.partners, "founded": g.founded, "website": g.website,
              "hq": {"address": g.hq_address, "city": g.hq_city, "uf": _norm_uf(g.hq_uf), "cep": g.hq_cep},
              "phone": g.phone, "whatsapp": g.whatsapp, "email": g.email, "linkedin": g.linkedin, "segments": g.segments,
              "brands": g.brands, "official_unit_count": g.official_unit_count, "companies": g.companies,
              "technologies": [t.model_dump() for t in res.technologies],
              "opportunities": [o.model_dump() for o in res.opportunities], "pending": res.pending}
    stats = {"group": "atualizado" if existing else "criado", "dealers_new": 0, "dealers_updated": 0, "people_new": 0, "people_updated": 0}
    if existing:
        locked = set(existing.get("validated_fields", []))
        upd = {}
        for k, v in fields.items():
            if k in locked:
                continue
            cur = existing.get(k)
            if k == "hq":
                cur = cur or {}
                upd[k] = {kk: cur.get(kk) or vv for kk, vv in v.items()}
            elif isinstance(v, list):
                if k in ("technologies", "opportunities"):
                    names = {(x.get("name") or x.get("product") or "").lower() for x in (cur or [])}
                    upd[k] = (cur or []) + [x for x in v if (x.get("name") or x.get("product") or "").lower() not in names]
                else:
                    upd[k] = list(dict.fromkeys((cur or []) + v))
            elif v not in (None, "") and not cur:
                upd[k] = v
        upd["updated_at"] = now()
        upd["last_research_at"] = now()
        await db.groups.update_one({"id": existing["id"]}, {"$set": upd})
        gid = existing["id"]
    else:
        gid = new_id()
        await db.groups.insert_one({"id": gid, "ws": ws, "name": g.name, "slug": key, "aliases": [], **fields,
                                    "stage": "Aguardando validação", "owner": user.get("email"), "products_interest": [],
                                    "notes": "", "archived": False, "validated_fields": [], "logo_url": None,
                                    "logo_source": None, "created_at": now(), "updated_at": now(), "last_research_at": now()})
    # logo
    grp = await db.groups.find_one({"id": gid})
    if not grp.get("logo_url") or grp.get("logo_source") not in ("manual",):
        logo, src = await find_logo(grp.get("website"))
        if logo:
            await db.groups.update_one({"id": gid}, {"$set": {"logo_url": logo, "logo_source": src}})
    # dealerships
    geo_budget = 12
    for d in res.dealerships:
        dk = slug(d.name + " " + (d.city or ""))
        ex = await db.dealerships.find_one({"ws": ws, "group_id": gid, "slug": dk})
        if not ex:  # tolerate naming variations: same city + (same address, or one name contained in the other)
            for cand in await db.dealerships.find({"ws": ws, "group_id": gid, "city": d.city}).to_list(200):
                a, b = slug(cand["name"]), slug(d.name)
                same_addr = d.address and cand.get("address") and slug(d.address)[:25] == slug(cand["address"])[:25]
                if same_addr or a in b or b in a:
                    ex = cand
                    break
        data = {k: v for k, v in d.model_dump().items() if v not in (None, "")}
        data["uf"] = _norm_uf(d.uf)
        if ex:
            upd = {k: v for k, v in data.items() if not ex.get(k) and k not in ex.get("validated_fields", [])}
            if ex.get("validation") == "confirmado":
                upd.pop("validation", None)
            if upd:
                await db.dealerships.update_one({"id": ex["id"]}, {"$set": {**upd, "updated_at": now()}})
                stats["dealers_updated"] += 1
            if ex.get("lat") is None and geo_budget > 0 and (data.get("address")):
                geo_budget -= 1
                await db.dealerships.update_one({"id": ex["id"]}, {"$set": await geocode(data.get("address"), data.get("city"), data.get("uf"))})
        else:
            geo = {"geo_precision": "estado" if data.get("uf") else None}
            if geo_budget > 0:
                geo_budget -= 1
                geo = await geocode(data.get("address"), data.get("city"), data.get("uf"))
            await db.dealerships.insert_one({"id": new_id(), "ws": ws, "group_id": gid, "slug": dk, **data, **geo,
                                             "stage": "Novo lead", "logo_url": None, "validated_fields": [],
                                             "created_at": now(), "updated_at": now()})
            stats["dealers_new"] += 1
    # people
    for p in res.people:
        pk = slug(p.name)
        ex = await db.contacts.find_one({"ws": ws, "group_id": gid, "slug": pk})
        data = {k: v for k, v in p.model_dump().items() if v not in (None, "")}
        if ex:
            upd = {k: v for k, v in data.items() if not ex.get(k)}
            if upd:
                await db.contacts.update_one({"id": ex["id"]}, {"$set": upd})
                stats["people_updated"] += 1
        else:
            await db.contacts.insert_one({"id": new_id(), "ws": ws, "group_id": gid, "slug": pk, **data, "created_at": now()})
            stats["people_new"] += 1
    await add_history(ws, gid, "research", f"Pesquisa automática: grupo {stats['group']}, {stats['dealers_new']} concessionárias novas, "
                      f"{stats['dealers_updated']} complementadas, {stats['people_new']} gestores novos.", user)
    await audit(ws, user, "research_merge", "group", gid, str(stats))
    return {"group_id": gid, **stats}


def _step(job: dict, label: str, status: str = "ok") -> None:
    job["steps"].append({"label": label, "status": status, "at": now().isoformat()})


async def run_research(job_id: str, ws: str, user: dict) -> None:
    job = await db.research_jobs.find_one({"id": job_id})
    q, focus = job["query"], job["focus"] or ["grupo", "concessionarias", "gestores", "contatos", "matriz", "tecnologias"]
    agent = job.get("agent_id", "bruno")

    async def save(**kw):
        job.update(kw)
        await db.research_jobs.update_one({"id": job_id}, {"$set": {k: job[k] for k in ("steps", "sources", "status", "result", "group_id", "merge", "error") if k in job}})

    async def task_status(st: str, **kw):
        if job.get("task_id"):
            await db.tasks.update_one({"id": job["task_id"]}, {"$set": {"status": st, **kw}})

    try:
        await task_status("Pesquisando", started_at=now())
        texts: list[str] = []
        _step(job, "Interpretando a solicitação e identificando a empresa e o grupo controlador")
        await save(status="Pesquisando")
        qs = [f"{q}. Identifique a empresa citada e o grupo empresarial controlador; nome oficial, razão social, CNPJ, site institucional, "
              f"endereço/telefone/e-mail da matriz, fundadores e sócios, segmentos, quantidade oficial de lojas, e liste TODAS as concessionárias/"
              f"unidades do grupo com marca, cidade, UF, endereço e telefone (consulte o site oficial e as páginas 'lojas'/'unidades')."]
        if any(f in focus for f in ("gestores", "contatos", "tecnologias")):
            qs.append(f"Sobre: {q}. Liste diretores, sócios, CEO, gerentes gerais/comerciais e gestores de TI, Marketing, CRM, Pós-Vendas e "
                      f"Financeiro com nome, cargo, empresa e perfil público do LinkedIn. Informe contatos profissionais PÚBLICOS. "
                      f"Identifique também sistemas usados (CRM, DMS, BI, NPS, WhatsApp, chatbot, IA).")
        for i, question in enumerate(qs):
            r = await ai.grounded_search(question, ws)
            texts.append(r["text"])
            job["sources"] = job.get("sources", []) + r["sources"]
            _step(job, f"Pesquisa web {i + 1}/{len(qs)} concluída ({len(r['sources'])} fontes){' — cache' if r.get('cached') else ''}")
            await save()
        await save(status="Analisando")
        await task_status("Analisando")
        _step(job, "Estruturando e cruzando informações")
        src_list = "\n".join(f"[{i}] {s['title']} {s['url']}" for i, s in enumerate(job["sources"][:40]))
        prompt = (f"Solicitação do usuário: {q}\nFoco: {', '.join(focus)}\n\nEVIDÊNCIAS COLETADAS NA WEB:\n" + "\n\n---\n".join(texts)[:30000] +
                  f"\n\nFONTES:\n{src_list}\n\nEstruture APENAS o que está nas evidências segundo este JSON Schema:\n{SCHEMA_HINT}\n"
                  "Regras: validation='confirmado' apenas quando a evidência é explícita e de fonte oficial/confiável; caso contrário 'pendente'. "
                  "source_url = URL exata de uma das fontes listadas. Diferencie marcas, empresas e unidades físicas. Liste em 'pending' os dados não encontrados "
                  "(ex.: 'CNPJ da matriz', 'e-mail do gestor de TI'). 'divergences' = informações conflitantes. 'opportunities' = categorias genéricas de soluções, sem alegar oferta comercial "
                  "(CRM, Business Intelligence, Pesquisa NPS, Inteligência de Mercado, IA Analítica, Gestão Financeira, Atendimento Digital, Assistente Virtual) com motivo ligado aos fatos; se o cliente já tem CRM/DMS, "
                  "sugira soluções complementares. 'answer' = resposta direta e curta à pergunta do usuário em português.")
        data = await ai.ask_json("Você estrutura pesquisas empresariais em JSON validado.", prompt, ws, kind="research_struct")
        try:
            res = ResearchResult.model_validate(data)
        except ValidationError as e:
            raise ai.AIError(f"Resultado inválido rejeitado pela validação: {str(e)[:300]}")
        _ground_records(res, texts, job["sources"])
        _step(job, f"Resultado validado: {len(res.dealerships)} concessionárias, {len(res.people)} gestores, {len(res.technologies)} tecnologias")
        await save(result=res.model_dump())
        merge = None
        if job.get("save", True):
            _step(job, "Verificando duplicidades e cadastrando no CRM")
            await save()
            merge = await merge_into_crm(ws, res, user)
            _step(job, f"CRM atualizado: grupo {merge['group']}, {merge['dealers_new']} unidades novas, {merge['people_new']} gestores novos")
        await save(status="Concluído", merge=merge, group_id=(merge or {}).get("group_id"))
        await task_status("Aguardando aprovação", finished_at=now(), result=res.answer or "Pesquisa concluída e cadastrada.",
                          group_id=(merge or {}).get("group_id"))
        await notify(ws, f"Pesquisa concluída: {res.group.name}", res.answer[:300], f"/crm/{(merge or {}).get('group_id', '')}")
    except Exception as e:
        log.exception("research failed")
        _step(job, f"Falha: {e}", "erro")
        await save(status="Falha na execução", error=str(e)[:400])
        await task_status("Falha na execução", error=str(e)[:400], finished_at=now())
        await notify(ws, "Falha na pesquisa", str(e)[:300])


async def start_research(body: ResearchIn, user: dict, task_id: str | None = None) -> dict:
    ws = user["ws"]
    ai.check_rate(user["user_id"])
    if not body.force:
        recent = await db.research_jobs.find_one({"ws": ws, "qkey": slug(body.query) + "|" + ",".join(sorted(body.focus)),
                                                  "status": {"$in": ["Pesquisando", "Analisando", "Na fila"]}})
        if recent:
            return clean(recent)
    job = {"id": new_id(), "ws": ws, "query": body.query, "focus": body.focus, "save": body.save, "agent_id": body.agent_id,
           "qkey": slug(body.query) + "|" + ",".join(sorted(body.focus)), "status": "Na fila", "steps": [], "sources": [],
           "result": None, "group_id": None, "merge": None, "error": None, "created_at": now(), "user_id": user["user_id"]}
    if not task_id:
        task_id = new_id()
        await db.tasks.insert_one({"id": task_id, "ws": ws, "type": "agent", "title": f"Pesquisa: {body.query[:80]}",
                                   "instruction": body.query, "agent_id": body.agent_id, "priority": "alta", "status": "Na fila",
                                   "created_at": now(), "created_by": user["email"], "approval": "pendente", "depends_on": [],
                                   "research_job_id": job["id"], "group_id": None, "due": None, "subtasks": []})
    job["task_id"] = task_id
    await db.research_jobs.insert_one(job)
    asyncio.create_task(run_research(job["id"], ws, user))
    return clean(job)


@router.post("/research", response_model=ResearchJob)
async def research(body: ResearchIn, user: dict = Depends(can_write)):
    if body.agent_id not in AGENT_BY_ID:
        raise HTTPException(400, "Agente inválido")
    try:
        return await start_research(body, user)
    except ai.AIError as e:
        raise HTTPException(429, str(e))


@router.get("/research/{job_id}", response_model=ResearchJob)
async def research_status(job_id: str, user: dict = Depends(get_user)):
    j = await db.research_jobs.find_one({"id": job_id, "ws": user["ws"]})
    if not j:
        raise HTTPException(404, "Pesquisa não encontrada")
    return clean(j)


@router.get("/research", response_model=list[ResearchJob])
async def research_list(user: dict = Depends(get_user)):
    since = now() - timedelta(days=3)
    return [clean(j) for j in await db.research_jobs.find({"ws": user["ws"], "created_at": {"$gte": since}}).sort("created_at", -1).to_list(20)]
