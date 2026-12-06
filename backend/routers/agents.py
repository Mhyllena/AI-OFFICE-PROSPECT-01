"""Agentes operacionais, tarefas persistentes com execução assíncrona real, chat com ferramentas e abordagens."""
import asyncio
import os
from zoneinfo import ZoneInfo
import json
import logging
from datetime import datetime, timedelta
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from lib import ai
from lib.auth import can_write, get_user
from lib.common import AGENT_BY_ID, AGENTS, PRODUCTS, STAGES, add_history, clean, local_now, new_id, notify, now, slug
from lib.db import db

router = APIRouter()
log = logging.getLogger("agents")
ACTIVE = ["Na fila", "Pesquisando", "Analisando", "Criando conteúdo", "Executando", "Encaminhando"]
MAX_CHAIN = 8

TOOLS = [
    {"type": "function", "function": {"name": "buscar_crm", "description": "Busca grupos/leads, concessionárias e contatos no CRM real.",
     "parameters": {"type": "object", "properties": {"texto": {"type": "string"}, "etapa": {"type": "string", "description": "filtrar por etapa do pipeline"}}}}},
    {"type": "function", "function": {"name": "detalhe_lead", "description": "Ficha completa de um grupo do CRM (dados, unidades, gestores, histórico).",
     "parameters": {"type": "object", "properties": {"nome_grupo": {"type": "string"}}, "required": ["nome_grupo"]}}},
    {"type": "function", "function": {"name": "pesquisar_web", "description": "Pesquisa real na internet (Google) para responder perguntas sobre empresas, sem cadastrar.",
     "parameters": {"type": "object", "properties": {"pergunta": {"type": "string"}}, "required": ["pergunta"]}}},
    {"type": "function", "function": {"name": "pesquisar_e_cadastrar", "description": "Inicia pesquisa externa completa de um grupo/concessionária e cadastra os resultados no CRM.",
     "parameters": {"type": "object", "properties": {"empresa": {"type": "string"}, "foco": {"type": "array", "items": {"type": "string", "enum": ["grupo", "concessionarias", "gestores", "contatos", "matriz", "tecnologias"]}}}, "required": ["empresa"]}}},
    {"type": "function", "function": {"name": "criar_tarefa", "description": "Cria tarefa/follow-up/reunião persistente (para o usuário ou um agente).",
     "parameters": {"type": "object", "properties": {"titulo": {"type": "string"}, "tipo": {"type": "string", "enum": ["task", "followup", "meeting", "presentation"]},
                    "prazo": {"type": "string", "description": "AAAA-MM-DDTHH:MM"}, "prioridade": {"type": "string", "enum": ["baixa", "media", "alta"]},
                    "nome_grupo": {"type": "string"}, "agente_id": {"type": "string"}}, "required": ["titulo"]}}},
    {"type": "function", "function": {"name": "listar_tarefas", "description": "Lista tarefas e follow-ups (pendentes, atrasados, de hoje).",
     "parameters": {"type": "object", "properties": {"filtro": {"type": "string", "enum": ["hoje", "atrasadas", "pendentes", "todas"]}}}}},
    {"type": "function", "function": {"name": "atualizar_etapa", "description": "Move um lead para outra etapa do pipeline.",
     "parameters": {"type": "object", "properties": {"nome_grupo": {"type": "string"}, "etapa": {"type": "string", "enum": STAGES}}, "required": ["nome_grupo", "etapa"]}}},
    {"type": "function", "function": {"name": "registrar_historico", "description": "Registra uma tratativa no histórico do lead.",
     "parameters": {"type": "object", "properties": {"nome_grupo": {"type": "string"}, "resumo": {"type": "string"}, "canal": {"type": "string"},
                    "contato": {"type": "string"}, "proximo_passo": {"type": "string"}}, "required": ["nome_grupo", "resumo"]}}},
    {"type": "function", "function": {"name": "base_conhecimento", "description": "Consulta produtos, condições e argumentos cadastrados na base AI Office Prospect.",
     "parameters": {"type": "object", "properties": {"texto": {"type": "string"}}}}},
]


def system_for(agent: dict | None) -> str:
    base = ("Você faz parte da equipe virtual AI Office Prospect (AI OFFICE PROSPECT), que prospecta grupos de concessionárias no Brasil. "
            "Categorias genéricas, não ofertas confirmadas; consulte a base cadastrada: " + " ".join(f"{n}: {d}" for n, d in PRODUCTS) +
            " Quando o cliente já possui CRM/DMS, sugira soluções complementares sem pressupor substituição. Não invente preços. "
            "Use as ferramentas para consultar dados reais e EXECUTAR ações autorizadas (não apenas explicar). Mensagens comerciais: "
            "naturais, gentis, objetivas, consultivas e não invasivas. Nunca envie mensagens: apenas redija. Seja conciso.")
    if agent:
        base += f"\nVocê é {agent['name']}, {agent['role']} — departamento {agent['department']}. Responsabilidades: {agent['responsibilities']}"
    return base


async def _find_group(ws: str, name: str) -> dict | None:
    return await db.groups.find_one({"ws": ws, "$or": [{"slug": slug(name)}, {"name": {"$regex": name, "$options": "i"}}]})


async def run_tool(name: str, args: dict, user: dict, depth: int) -> dict:
    ws = user["ws"]
    try:
        if name == "buscar_crm":
            f: dict = {"ws": ws, "archived": False}
            if args.get("texto"):
                f["$or"] = [{"name": {"$regex": args["texto"], "$options": "i"}}, {"brands": {"$regex": args["texto"], "$options": "i"}},
                            {"opportunities.product": {"$regex": args["texto"], "$options": "i"}}]
            if args.get("etapa"):
                f["stage"] = args["etapa"]
            gs = await db.groups.find(f, {"_id": 0, "id": 1, "name": 1, "stage": 1, "brands": 1, "hq": 1, "opportunities": 1, "updated_at": 1}).to_list(40)
            return {"grupos": [{**g, "updated_at": str(g.get("updated_at"))} for g in gs]}
        if name == "detalhe_lead":
            g = await _find_group(ws, args["nome_grupo"])
            if not g:
                return {"erro": "Grupo não encontrado no CRM"}
            gid = g["id"]
            ds = await db.dealerships.find({"ws": ws, "group_id": gid}, {"_id": 0, "name": 1, "brand": 1, "city": 1, "uf": 1, "stage": 1}).to_list(80)
            cs = await db.contacts.find({"ws": ws, "group_id": gid}, {"_id": 0, "name": 1, "role": 1, "email": 1, "linkedin": 1, "validation": 1}).to_list(60)
            hs = await db.history.find({"ws": ws, "group_id": gid}, {"_id": 0, "date": 1, "summary": 1, "next_step": 1}).sort("created_at", -1).to_list(10)
            g.pop("_id", None)
            return json.loads(json.dumps({"grupo": g, "concessionarias": ds, "gestores": cs, "historico": hs}, default=str))
        if name == "pesquisar_web":
            r = await ai.grounded_search(args["pergunta"], ws)
            return {"resposta": r["text"], "fontes": r["sources"][:10]}
        if name == "pesquisar_e_cadastrar":
            from routers.research import ResearchIn, start_research
            job = await start_research(ResearchIn(query=args["empresa"], focus=args.get("foco") or []), user)
            return {"ok": True, "pesquisa_id": job["id"], "mensagem": "Pesquisa iniciada; acompanhe em Pesquisa inteligente. O CRM será preenchido ao concluir."}
        if name == "criar_tarefa":
            g = await _find_group(ws, args["nome_grupo"]) if args.get("nome_grupo") else None
            agent_id = args.get("agente_id") if args.get("agente_id") in AGENT_BY_ID else None
            t = await create_task_doc(user, TaskIn(title=args["titulo"], type=args.get("tipo", "task"), due=args.get("prazo"),
                                                   priority=args.get("prioridade", "media"), group_id=g["id"] if g else None,
                                                   agent_id=agent_id, instruction=args["titulo"]), depth=depth + 1,
                                      run=bool(agent_id) and depth < 2)
            return {"ok": True, "tarefa_id": t["id"]}
        if name == "listar_tarefas":
            fl = args.get("filtro", "pendentes")
            f = {"ws": ws, "status": {"$nin": ["Concluído", "Cancelada"]}}
            n = local_now()
            if fl == "hoje":
                f["due"] = {"$gte": n.strftime("%Y-%m-%d"), "$lt": (n + timedelta(days=1)).strftime("%Y-%m-%d")}
            elif fl == "atrasadas":
                f["due"] = {"$lt": n.strftime("%Y-%m-%dT%H:%M"), "$ne": None}
            elif fl == "todas":
                f.pop("status")
            ts = await db.tasks.find(f, {"_id": 0, "title": 1, "status": 1, "due": 1, "priority": 1, "type": 1, "agent_id": 1}).to_list(60)
            return {"tarefas": ts}
        if name == "atualizar_etapa":
            g = await _find_group(ws, args["nome_grupo"])
            if not g:
                return {"erro": "Grupo não encontrado"}
            if user["role"] == "visualizador":
                return {"erro": "Sem permissão"}
            await db.groups.update_one({"id": g["id"]}, {"$set": {"stage": args["etapa"], "updated_at": now()}})
            await add_history(ws, g["id"], "status_change", f"Etapa alterada via IA: {g.get('stage')} → {args['etapa']}", user)
            return {"ok": True}
        if name == "registrar_historico":
            g = await _find_group(ws, args["nome_grupo"])
            if not g:
                return {"erro": "Grupo não encontrado"}
            await add_history(ws, g["id"], "interaction", args["resumo"], user, channel=args.get("canal"),
                              contact_name=args.get("contato"), next_step=args.get("proximo_passo"))
            return {"ok": True}
        if name == "base_conhecimento":
            f = {"ws": ws}
            if args.get("texto"):
                f["$or"] = [{"title": {"$regex": args["texto"], "$options": "i"}}, {"content": {"$regex": args["texto"], "$options": "i"}}]
            ks = await db.knowledge.find(f, {"_id": 0, "title": 1, "category": 1, "product": 1, "content": 1}).to_list(20)
            return {"itens": ks}
    except Exception as e:
        log.exception("tool %s", name)
        return {"erro": str(e)[:300]}
    return {"erro": "ferramenta desconhecida"}


async def run_with_tools(system: str, history: list[dict], text: str, user: dict, files: list[dict] | None = None, depth: int = 0) -> tuple[str, list[str]]:
    """Real LLM call with function tools; executes authorized actions. Returns (answer, actions)."""
    ai.check_rate(user["user_id"])
    messages = [ai.system_message(system)]
    messages.extend({"role": item["role"], "content": item["content"][:2000]} for item in history[-12:])
    messages.append(ai.attachment_message(text, files))
    actions = []
    write_tools = {"pesquisar_e_cadastrar", "criar_tarefa", "atualizar_etapa", "registrar_historico"}
    tools = [tool for tool in TOOLS if user["role"] != "visualizador" or tool["function"]["name"] not in write_tools]
    allowed = {tool["function"]["name"] for tool in tools}
    try:
        for _ in range(7):
            result, usage = await ai.complete(messages, tools)
            calls = result.get("tool_calls") or []
            if not calls:
                answer = (result.get("content") or "").strip()
                if not answer:
                    raise ai.AIError("O agente retornou uma resposta vazia.")
                await ai._track("agent", user["ws"], True, usage=usage)
                return answer, actions
            messages.append(result)
            for call in calls[:8]:
                function = call["function"]
                name = function["name"]
                args = function.get("arguments") or {}
                if isinstance(args, str):
                    args = json.loads(args)
                output = await run_tool(name, args, user, depth) if name in allowed else {"erro": "Sem permissão"}
                if "erro" not in output:
                    actions.append(name)
                reply = {"role": "tool", "content": json.dumps(output, default=str, ensure_ascii=False)[:20000]}
                if ai.PROVIDER == "ollama":
                    reply["tool_name"] = name
                else:
                    reply["tool_call_id"] = call["id"]
                messages.append(reply)
        raise ai.AIError("O agente atingiu o limite de etapas.")
    except (ai.AIError, ValueError, KeyError) as exc:
        error = str(exc) if isinstance(exc, ai.AIError) else "Resposta de ferramenta inválida."
        await ai._track("agent", user["ws"], False, error)
        raise ai.AIError(error) from None


# ------------------------------- tasks -------------------------------
class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    instruction: str = ""
    type: Literal["task", "followup", "meeting", "presentation", "agent"] = "task"
    agent_id: Optional[str] = None
    group_id: Optional[str] = None
    dealership_id: Optional[str] = None
    priority: Literal["baixa", "media", "alta"] = "media"
    due: Optional[str] = None
    reminder_minutes: int = 30
    subtasks: list[dict] = []
    assignee: Optional[str] = None
    depends_on: list[str] = []
    file_ids: list[str] = []


async def create_task_doc(user: dict, body: TaskIn, depth: int = 0, run: bool = True, extra: dict | None = None) -> dict:
    if body.agent_id and body.agent_id not in AGENT_BY_ID:
        raise HTTPException(400, "Agente inválido")
    for entity, entity_id in ((db.groups, body.group_id), (db.dealerships, body.dealership_id)):
        if entity_id and not await entity.find_one({"id": entity_id, "ws": user["ws"]}):
            raise HTTPException(404, "Lead não encontrado neste workspace.")
    key = slug(body.title + body.instruction)[:120]
    dup = await db.tasks.find_one({"ws": user["ws"], "dedupe": key, "status": {"$in": ACTIVE}})
    if dup:
        return clean(dup)
    t = {"id": new_id(), "ws": user["ws"], **body.model_dump(), "dedupe": key, "depth": depth,
         "type": "agent" if body.agent_id and body.type == "task" else body.type,
         "status": "Na fila" if body.agent_id and run else "Pendente", "approval": "pendente" if body.agent_id else None,
         "created_at": now(), "created_by": user["email"], "started_at": None, "finished_at": None, "result": None,
         "error": None, "notified": False, "log": [], **(extra or {})}
    await db.tasks.insert_one(t)
    if t["group_id"]:
        await add_history(user["ws"], t["group_id"], "task", f"Tarefa criada: {t['title']}", user)
    if body.agent_id and run:
        asyncio.create_task(execute_task(t["id"], user))
    return clean(t)


def _status_for(agent: dict) -> str:
    if "pesquisa_web" in agent["tools"]:
        return "Pesquisando"
    if agent["room"] in ("marketing", "prospeccao", "relacionamento"):
        return "Criando conteúdo"
    if agent["room"] in ("inteligencia", "gestao", "gerencia"):
        return "Analisando"
    return "Executando"


async def execute_task(task_id: str, user: dict) -> None:
    t = await db.tasks.find_one({"id": task_id})
    if not t or not t.get("agent_id"):
        return
    for dep in t.get("depends_on", []):  # wait for dependencies (sequential chain)
        for _ in range(240):
            d = await db.tasks.find_one({"id": dep, "ws": user["ws"]}, {"status": 1})
            if not d or d["status"] in ("Concluído", "Aguardando aprovação", "Falha na execução"):
                break
            await asyncio.sleep(5)
    agent = AGENT_BY_ID[t["agent_id"]]
    await db.tasks.update_one({"id": task_id}, {"$set": {"status": _status_for(agent), "started_at": now()}})
    ctx = ""
    if t.get("group_id"):
        g = await db.groups.find_one({"id": t["group_id"], "ws": user["ws"]}, {"_id": 0, "name": 1})
        ctx += f"\nLead relacionado: {g['name'] if g else '-'} (use detalhe_lead para consultar)."
    for dep in t.get("depends_on", []):
        d = await db.tasks.find_one({"id": dep, "ws": user["ws"]})
        if d and d.get("result"):
            ctx += f"\nResultado da etapa anterior ({AGENT_BY_ID.get(d.get('agent_id'), {}).get('name', '')}):\n{d['result'][:6000]}"
    if t.get("feedback"):
        ctx += f"\nAlterações solicitadas pelo usuário: {t['feedback']}\nVersão anterior:\n{(t.get('result') or '')[:4000]}"
    try:
        from routers.crm import files_for_ai
        files = await files_for_ai(user["ws"], t.get("file_ids", []))
        answer, actions = await run_with_tools(system_for(agent), [], f"Tarefa: {t['title']}\nInstrução: {t.get('instruction') or t['title']}{ctx}",
                                               user, files, depth=t.get("depth", 0))
        await db.tasks.update_one({"id": task_id}, {"$set": {"status": "Aguardando aprovação", "result": answer, "actions": actions,
                                                             "finished_at": now(), "error": None}})
        await notify(user["ws"], f"{agent['name']} concluiu: {t['title'][:80]}", "Aguardando sua aprovação", "/tarefas")
    except Exception as e:
        await db.tasks.update_one({"id": task_id}, {"$set": {"status": "Falha na execução", "error": str(e)[:400], "finished_at": now()}})
        await notify(user["ws"], f"Falha na tarefa de {agent['name']}", str(e)[:200], "/tarefas")


@router.get("/agents")
async def agents(user: dict = Depends(get_user)):
    ws = user["ws"]
    active = await db.tasks.find({"ws": ws, "agent_id": {"$ne": None}, "status": {"$in": ACTIVE + ["Aguardando aprovação"]}},
                                 {"_id": 0, "agent_id": 1, "status": 1, "title": 1}).to_list(500)
    done = {c["_id"]: c["n"] for c in await db.tasks.aggregate([{"$match": {"ws": ws, "status": "Concluído"}}, {"$group": {"_id": "$agent_id", "n": {"$sum": 1}}}]).to_list(50)}
    out = []
    for a in AGENTS:
        mine = [x for x in active if x["agent_id"] == a["id"]]
        running = next((x for x in mine if x["status"] in ACTIVE), None)
        waiting = [x for x in mine if x["status"] == "Aguardando aprovação"]
        out.append({**a, "status": running["status"] if running else ("Aguardando aprovação" if waiting else "Disponível"),
                    "current": running["title"] if running else None, "pending": len(mine), "done": done.get(a["id"], 0)})
    return out


@router.get("/tasks")
async def list_tasks(agent_id: str = "", status: str = "", group_id: str = "", type: str = "", user: dict = Depends(get_user)):
    f: dict = {"ws": user["ws"]}
    for k, v in (("agent_id", agent_id), ("status", status), ("group_id", group_id), ("type", type)):
        if v:
            f[k] = v
    return [clean(t) for t in await db.tasks.find(f).sort("created_at", -1).to_list(500)]


@router.post("/tasks")
async def create_task(body: TaskIn, user: dict = Depends(can_write)):
    return await create_task_doc(user, body)


class TaskAction(BaseModel):
    action: Literal["approve", "reject", "changes", "forward", "complete", "reopen", "cancel", "update", "retry"]
    feedback: str = ""
    agent_id: Optional[str] = None
    data: dict = {}


@router.post("/tasks/{tid}/action")
async def task_action(tid: str, body: TaskAction, user: dict = Depends(can_write)):
    t = await db.tasks.find_one({"id": tid, "ws": user["ws"]})
    if not t:
        raise HTTPException(404, "Tarefa não encontrada")
    upd: dict = {}
    a = body.action
    if a == "approve":
        upd = {"approval": "aprovado", "status": "Concluído", "approved_at": now(), "approved_by": user["email"]}
        if t.get("group_id") and t.get("result"):
            await add_history(user["ws"], t["group_id"], "agent_result", f"Entrega aprovada ({AGENT_BY_ID.get(t.get('agent_id'), {}).get('name', 'agente')}): {t['result'][:1500]}", user)
    elif a == "reject":
        upd = {"approval": "rejeitado", "status": "Concluído", "feedback": body.feedback}
    elif a in ("changes", "retry"):
        if not t.get("agent_id"):
            raise HTTPException(400, "Tarefa sem agente")
        upd = {"status": "Na fila", "feedback": body.feedback or t.get("feedback"), "approval": "pendente"}
        await db.tasks.update_one({"id": tid}, {"$set": upd})
        asyncio.create_task(execute_task(tid, user))
        return clean(await db.tasks.find_one({"id": tid}))
    elif a == "forward":
        if body.agent_id not in AGENT_BY_ID:
            raise HTTPException(400, "Agente inválido")
        if t.get("depth", 0) >= MAX_CHAIN:
            raise HTTPException(400, "Limite de encaminhamentos atingido")
        await db.tasks.update_one({"id": tid}, {"$set": {"status": "Concluído", "approval": t.get("approval") or "encaminhado"}})
        nt = await create_task_doc(user, TaskIn(title=f"{t['title']} (encaminhado)", instruction=body.feedback or t.get("instruction", ""),
                                                agent_id=body.agent_id, group_id=t.get("group_id"), depends_on=[tid], priority=t.get("priority", "media")),
                                   depth=t.get("depth", 0) + 1)
        return nt
    elif a == "complete":
        upd = {"status": "Concluído", "finished_at": now()}
        if t.get("group_id"):
            await add_history(user["ws"], t["group_id"], "task_done", f"Concluída: {t['title']}", user)
    elif a == "reopen":
        upd = {"status": "Pendente", "notified": False}
    elif a == "cancel":
        upd = {"status": "Cancelada"}
    elif a == "update":
        allowed = {"title", "due", "priority", "subtasks", "assignee", "instruction", "reminder_minutes", "group_id", "type"}
        upd = {k: v for k, v in body.data.items() if k in allowed}
        if "due" in upd:
            upd["notified"] = False
            upd["overdue_notified"] = False
    await db.tasks.update_one({"id": tid}, {"$set": upd})
    return clean(await db.tasks.find_one({"id": tid}))


@router.delete("/tasks/{tid}")
async def delete_task(tid: str, user: dict = Depends(can_write)):
    await db.tasks.delete_one({"id": tid, "ws": user["ws"]})
    return {"ok": True}


class FlowIn(BaseModel):
    company: str = Field(min_length=2, max_length=200)


FLOW = [("sofia", "Analise as informações pesquisadas do grupo e destaque marcas, regiões, tecnologias e oportunidades."),
        ("diego", "Identifique as soluções AI Office Prospect mais adequadas e os argumentos comerciais."),
        ("nina", "Selecione/proponha materiais de marketing adequados para a abordagem."),
        ("marina", "Crie abordagens curtas para WhatsApp, e-mail e LinkedIn para os decisores identificados."),
        ("helena", "Revise as entregas anteriores, aponte ajustes e priorize as ações."),
        ("rafael", "Organize os próximos passos com responsáveis e prazos sugeridos.")]


@router.post("/flows/prospect")
async def prospect_flow(body: FlowIn, user: dict = Depends(can_write)):
    """Fluxo completo entre agentes: pesquisa → inteligência → consultoria → marketing → SDR → gerência → coordenação."""
    from routers.research import ResearchIn, start_research
    job = await start_research(ResearchIn(query=body.company, agent_id="bruno"), user)
    prev = job["task_id"]
    ids = [prev]
    for i, (aid, instr) in enumerate(FLOW):
        t = await create_task_doc(user, TaskIn(title=f"{body.company}: etapa {i + 2} — {AGENT_BY_ID[aid]['department']}",
                                               instruction=f"Grupo: {body.company}. {instr} Consulte o CRM com detalhe_lead.",
                                               agent_id=aid, depends_on=[prev], priority="alta"), depth=i + 1)
        prev = t["id"]
        ids.append(prev)
    return {"research_job_id": job["id"], "task_ids": ids}


# ------------------------------- chat -------------------------------
class ChatIn(BaseModel):
    conversation_id: Optional[str] = None
    agent_id: Optional[str] = None
    text: str = Field(min_length=1, max_length=12000)
    file_ids: list[str] = []
    regenerate: bool = False
    edit_message_id: Optional[str] = None


@router.get("/conversations")
async def conversations(user: dict = Depends(get_user)):
    return [clean(c) for c in await db.conversations.find({"ws": user["ws"], "user_id": user["user_id"]}).sort("updated_at", -1).to_list(200)]


@router.get("/conversations/{cid}")
async def conversation(cid: str, user: dict = Depends(get_user)):
    c = await db.conversations.find_one({"id": cid, "ws": user["ws"], "user_id": user["user_id"]})
    if not c:
        raise HTTPException(404, "Conversa não encontrada")
    c = clean(c)
    c["messages"] = [clean(m) for m in await db.messages.find({"conversation_id": cid}).sort("created_at", 1).to_list(1000)]
    return c


@router.delete("/conversations/{cid}")
async def delete_conversation(cid: str, user: dict = Depends(get_user)):
    result = await db.conversations.delete_one({"id": cid, "ws": user["ws"], "user_id": user["user_id"]})
    if not result.deleted_count:
        raise HTTPException(404, "Conversa não encontrada")
    return {"ok": True}


@router.post("/chat")
async def chat(body: ChatIn, user: dict = Depends(get_user)):
    cid = body.conversation_id
    if cid:
        conv = await db.conversations.find_one({"id": cid, "ws": user["ws"], "user_id": user["user_id"]})
        if not conv:
            raise HTTPException(404, "Conversa não encontrada")
    else:
        cid = new_id()
        conv = {"id": cid, "ws": user["ws"], "user_id": user["user_id"], "title": body.text[:60], "agent_id": body.agent_id,
                "created_at": now(), "updated_at": now()}
        await db.conversations.insert_one(conv)
    msgs = await db.messages.find({"conversation_id": cid}).sort("created_at", 1).to_list(200)
    if body.edit_message_id:  # edit a user request: drop it and everything after
        idx = next((i for i, m in enumerate(msgs) if m["id"] == body.edit_message_id), None)
        if idx is not None:
            await db.messages.delete_many({"conversation_id": cid, "created_at": {"$gte": msgs[idx]["created_at"]}})
            msgs = msgs[:idx]
    elif body.regenerate and msgs and msgs[-1]["role"] == "assistant":
        await db.messages.delete_one({"id": msgs[-1]["id"]})
        msgs = msgs[:-1]
    if not (body.regenerate and msgs and msgs[-1]["role"] == "user"):
        um = {"id": new_id(), "conversation_id": cid, "role": "user", "content": body.text, "file_ids": body.file_ids, "created_at": now()}
        await db.messages.insert_one(um)
    else:
        msgs = msgs[:-1]
    agent = AGENT_BY_ID.get(body.agent_id or conv.get("agent_id") or "")
    from routers.crm import files_for_ai
    files = await files_for_ai(user["ws"], body.file_ids)
    try:
        answer, actions = await run_with_tools(system_for(agent) + f"\nData de hoje: {now().strftime('%Y-%m-%d')}.",
                                               [{"role": m["role"], "content": m["content"]} for m in msgs], body.text, user, files)
    except ai.AIError as e:
        answer, actions = f"⚠️ {e}", []
    am = {"id": new_id(), "conversation_id": cid, "role": "assistant", "content": answer, "actions": actions,
          "agent_id": agent["id"] if agent else None, "created_at": now()}
    await db.messages.insert_one(am)
    await db.conversations.update_one({"id": cid}, {"$set": {"updated_at": now()}})
    return {"conversation_id": cid, "message": clean(am)}


# ------------------------------- approaches -------------------------------
class ApproachIn(BaseModel):
    group_id: Optional[str] = None
    dealership_id: Optional[str] = None
    contact_id: Optional[str] = None
    channel: str = "WhatsApp para gestores"
    objective: str = "Primeiro contato"
    tone: str = "consultivo e gentil"
    variants: int = Field(default=2, ge=1, le=4)
    extra: str = ""


@router.post("/approaches/generate")
async def gen_approach(body: ApproachIn, user: dict = Depends(can_write)):
    ws = user["ws"]
    ctx = []
    if body.group_id:
        g = await db.groups.find_one({"id": body.group_id, "ws": ws})
        if g:
            hs = await db.history.find({"ws": ws, "group_id": g["id"]}).sort("created_at", -1).to_list(5)
            ctx.append(f"Grupo: {g['name']} | marcas: {', '.join(g.get('brands', []))} | etapa: {g.get('stage')} | "
                       f"tecnologias: {', '.join(t.get('name', '') for t in g.get('technologies', []))} | oportunidades: "
                       f"{', '.join(o.get('product', '') for o in g.get('opportunities', []))}\nÚltimas tratativas: " +
                       " / ".join(f"{h.get('date')}: {h['summary'][:200]}" for h in hs))
    if body.dealership_id:
        d = await db.dealerships.find_one({"id": body.dealership_id, "ws": ws})
        if d:
            ctx.append(f"Concessionária: {d['name']} ({d.get('brand')}, {d.get('city')}/{d.get('uf')})")
    if body.contact_id:
        c = await db.contacts.find_one({"id": body.contact_id, "ws": ws})
        if c:
            ctx.append(f"Destinatário: {c['name']} — {c.get('role')} ({c.get('department')})")
    products = await db.knowledge.find({"ws": ws, "category": "Produto"}, {"title": 1, "product": 1, "content": 1}).to_list(30)
    if products:
        ctx.append("Produtos cadastrados no workspace:\n" + "\n".join(
            f"- {item.get('product') or item['title']}: {item.get('content', '')[:400]}" for item in products
        ))
    try:
        data = await ai.ask_json(system_for(AGENT_BY_ID["marina"]),
                                 f"{chr(10).join(ctx)}\nCanal: {body.channel}\nObjetivo: {body.objective}\nTom: {body.tone}\n{body.extra}\n"
                                 f"Gere {body.variants} alternativas. JSON: {{\"variants\":[{{\"title\":str,\"subject\":str|null,\"text\":str}}]}}. "
                                 "Textos curtos, naturais, sem pressão, sem redundância; use [Seu nome] para a assinatura.", ws, kind="approach")
        if not isinstance(data, dict) or not isinstance(data.get("variants"), list):
            raise ai.AIError("A IA não retornou abordagens válidas.")
        variants = [v for v in data["variants"] if isinstance(v, dict) and isinstance(v.get("text"), str) and v["text"].strip()]
    except ai.AIError as e:
        raise HTTPException(502, str(e))
    if not variants:
        raise HTTPException(502, "A IA não retornou abordagens válidas")
    return {"variants": variants}


class ApproachSave(BaseModel):
    group_id: Optional[str] = None
    contact_id: Optional[str] = None
    channel: str
    objective: str
    tone: str = ""
    title: str = ""
    subject: Optional[str] = None
    text: str = Field(min_length=1)
    material_ids: list[str] = []
    link_history: bool = True


@router.get("/approaches")
async def list_approaches(group_id: str = "", user: dict = Depends(get_user)):
    f = {"ws": user["ws"], **({"group_id": group_id} if group_id else {})}
    return [clean(a) for a in await db.approaches.find(f).sort("created_at", -1).to_list(300)]


@router.post("/approaches")
async def save_approach(body: ApproachSave, user: dict = Depends(can_write)):
    a = {"id": new_id(), "ws": user["ws"], **body.model_dump(), "created_by": user["email"], "created_at": now()}
    await db.approaches.insert_one(a)
    if body.group_id and body.link_history:
        await add_history(user["ws"], body.group_id, "approach", f"Abordagem salva ({body.channel} — {body.objective}): {body.text[:600]}", user, channel=body.channel)
    return clean(a)


@router.delete("/approaches/{aid}")
async def delete_approach(aid: str, user: dict = Depends(can_write)):
    await db.approaches.delete_one({"id": aid, "ws": user["ws"]})
    return {"ok": True}


async def recover_interrupted() -> None:
    """Tasks interrupted by a restart are re-queued once; research jobs are marked as failed (can be re-run)."""
    await db.research_jobs.update_many({"status": {"$in": ["Na fila", "Pesquisando", "Analisando"]}},
                                       {"$set": {"status": "Falha na execução", "error": "Interrompida por reinício do servidor"}})
    async for t in db.tasks.find({"status": {"$in": ACTIVE}, "agent_id": {"$ne": None}}):
        if t.get("research_job_id"):
            await db.tasks.update_one({"id": t["id"]}, {"$set": {"status": "Falha na execução", "error": "Interrompida"}})
            continue
        m = await db.members.find_one({"email": t.get("created_by"), "ws": t["ws"], "status": "active"})
        if m and m["role"] != "visualizador":
            asyncio.create_task(execute_task(t["id"], clean(m)))
        else:
            await db.tasks.update_one({"id": t["id"], "ws": t["ws"]}, {"$set": {
                "status": "Falha na execução", "error": "Responsável sem acesso ativo ao workspace",
            }})


async def scheduler_loop() -> None:
    """Real backend scheduler: reminders before due time and overdue alerts for tasks/follow-ups."""
    while True:
        try:
            n = datetime.now(ZoneInfo(os.environ.get("APP_TZ", "America/Sao_Paulo")))
            soon = (n + timedelta(minutes=30)).strftime("%Y-%m-%dT%H:%M")
            nows = n.strftime("%Y-%m-%dT%H:%M")
            async for t in db.tasks.find({"due": {"$ne": None, "$lte": soon}, "notified": False, "status": {"$nin": ["Concluído", "Cancelada"]}}):
                await notify(t["ws"], f"Lembrete: {t['title'][:100]}", f"Prazo: {t['due']}", "/tarefas")
                await db.tasks.update_one({"id": t["id"]}, {"$set": {"notified": True}})
            async for t in db.tasks.find({"due": {"$ne": None, "$lt": nows}, "overdue_notified": {"$ne": True}, "status": {"$nin": ["Concluído", "Cancelada"]}}):
                await notify(t["ws"], f"Tarefa atrasada: {t['title'][:100]}", f"Prazo era {t['due']}", "/tarefas")
                await db.tasks.update_one({"id": t["id"]}, {"$set": {"overdue_notified": True}})
        except Exception:
            log.exception("scheduler")
        await asyncio.sleep(60)
