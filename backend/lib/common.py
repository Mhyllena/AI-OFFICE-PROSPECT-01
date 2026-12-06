"""Shared helpers, constants (pipeline, agents, products) and small DB utilities."""
import os
import re
import unicodedata
import uuid
from datetime import datetime, timezone

from lib.db import db

ADMIN_EMAILS = {email.strip().lower() for email in os.environ.get("APP_ADMIN_EMAILS", "").split(",") if email.strip()}
MAIN_WS = "main"
ROLES = ["admin", "gestor", "colaborador", "visualizador"]

STAGES = [
    "Novo lead", "Em pesquisa", "Aguardando validação", "Em prospecção", "Primeiro contato",
    "Aguardando retorno", "Apresentação agendada", "Apresentação realizada", "Proposta enviada",
    "Em negociação", "Aguardando decisão", "Follow-up", "Contrato fechado", "Sem interesse",
    "Retomar futuramente",
]

TASK_STATUSES = ["Disponível", "Pesquisando", "Analisando", "Criando conteúdo", "Executando",
                 "Aguardando aprovação", "Encaminhando", "Concluído", "Falha na execução"]

PRODUCTS = [
    ("CRM", "Categoria genérica de gestão de relacionamento com clientes."),
    ("Business Intelligence", "Categoria de análise de dados e indicadores."),
    ("Pesquisa NPS", "Categoria de pesquisa de satisfação."),
    ("Inteligência de Mercado", "Categoria de análise de mercado."),
    ("IA Analítica", "Categoria de análise assistida por IA."),
    ("Gestão Financeira", "Categoria de gestão financeira."),
    ("Atendimento Digital", "Categoria de comunicação com clientes."),
    ("Assistente Virtual", "Categoria de assistência automatizada."),
]

# The 17 existing characters of the 3D office, turned into operational agents.
_D = {
    "recepcao": "Recepção", "gerencia": "Gerência Comercial", "coordenacao": "Coordenação de Projetos",
    "pesquisa": "Prospecção (Pesquisa e Mapeamento)", "inteligencia": "Inteligência de Mercado",
    "gestao": "Gestão e Indicadores", "prospeccao": "Atendimento e SDR", "relacionamento": "Relacionamento e Follow-up",
    "crm": "CRM e Operações", "marketing": "Marketing", "consultoria": "Consultoria Comercial",
    "tecnologia": "Tecnologia e Implantação", "adm": "Administrativo e Financeiro",
}
AGENTS = [
    {"id": "lia", "name": "Lia", "room": "recepcao", "department": _D["recepcao"], "role": "Recepcionista",
     "responsibilities": "Recebe solicitações, entende o pedido e encaminha ao agente correto.", "tools": ["crm_busca", "tarefas"]},
    {"id": "helena", "name": "Helena", "room": "gerencia", "department": _D["gerencia"], "role": "Gerente Comercial",
     "responsibilities": "Revisa entregas, acompanha pipeline, prioriza oportunidades, valida estratégias e identifica negociações paradas.", "tools": ["crm_busca", "pipeline", "tarefas"]},
    {"id": "rafael", "name": "Rafael", "room": "coordenacao", "department": _D["coordenacao"], "role": "Coordenador de Projetos",
     "responsibilities": "Distribui tarefas, coordena agentes, organiza prioridades, acompanha prazos e encaminha demandas.", "tools": ["tarefas", "crm_busca"]},
    {"id": "bruno", "name": "Bruno", "room": "pesquisa", "department": _D["pesquisa"], "role": "Agente de Pesquisa",
     "responsibilities": "Pesquisa grupos, concessionárias, gestores, contatos e novas oportunidades na internet. Cadastra e complementa leads.", "tools": ["pesquisa_web", "pesquisar_e_cadastrar", "crm_busca"]},
    {"id": "camila", "name": "Camila", "room": "pesquisa", "department": _D["pesquisa"], "role": "Agente de Mapeamento",
     "responsibilities": "Mapeia unidades, endereços e presença geográfica dos grupos.", "tools": ["pesquisa_web", "pesquisar_e_cadastrar", "crm_busca"]},
    {"id": "sofia", "name": "Sofia", "room": "inteligencia", "department": _D["inteligencia"], "role": "Analista de Inteligência de Mercado",
     "responsibilities": "Analisa grupos empresariais, marcas, regiões, tecnologias e oportunidades comerciais.", "tools": ["crm_busca", "pesquisa_web"]},
    {"id": "diego", "name": "Diego", "room": "inteligencia", "department": _D["consultoria"], "role": "Consultor Comercial",
     "responsibilities": "Analisa clientes, identifica soluções AI Office Prospect adequadas, prepara reuniões, propostas e argumentos.", "tools": ["crm_busca", "base_conhecimento"]},
    {"id": "otavio", "name": "Otávio", "room": "gestao", "department": _D["gestao"], "role": "Analista de Indicadores",
     "responsibilities": "Acompanha indicadores do CRM, conversões e gera status para o CRM externo.", "tools": ["crm_busca", "pipeline"]},
    {"id": "marina", "name": "Marina", "room": "prospeccao", "department": _D["prospeccao"], "role": "SDR",
     "responsibilities": "Cria abordagens, mensagens de WhatsApp, e-mails, LinkedIn, roteiros de ligação e follow-ups.", "tools": ["crm_busca", "abordagens"]},
    {"id": "thiago", "name": "Thiago", "room": "prospeccao", "department": _D["prospeccao"], "role": "Agente de Atendimento",
     "responsibilities": "Prepara roteiros de ligação e respostas a objeções.", "tools": ["crm_busca", "abordagens"]},
    {"id": "julia", "name": "Júlia", "room": "prospeccao", "department": _D["pesquisa"], "role": "Agente de Prospecção",
     "responsibilities": "Localiza decisores e contatos profissionais públicos.", "tools": ["pesquisa_web", "pesquisar_e_cadastrar", "crm_busca"]},
    {"id": "pedro", "name": "Pedro", "room": "relacionamento", "department": _D["relacionamento"], "role": "Agente de Follow-up",
     "responsibilities": "Agenda e redige follow-ups, acompanha retornos pendentes.", "tools": ["crm_busca", "tarefas", "abordagens"]},
    {"id": "ana", "name": "Ana", "room": "relacionamento", "department": _D["relacionamento"], "role": "Agente de Relacionamento",
     "responsibilities": "Mantém o relacionamento e registra tratativas no histórico.", "tools": ["crm_busca", "historico"]},
    {"id": "lucas", "name": "Lucas", "room": "crm", "department": _D["tecnologia"], "role": "Agente de Tecnologia e Implantação",
     "responsibilities": "Identifica sistemas utilizados (CRM, DMS, BI), requisitos técnicos, integrações e pendências operacionais.", "tools": ["crm_busca", "pesquisa_web"]},
    {"id": "bia", "name": "Bia", "room": "crm", "department": _D["adm"], "role": "Agente Administrativo e Financeiro",
     "responsibilities": "Organiza informações administrativas, propostas, condições comerciais e documentos.", "tools": ["crm_busca", "propostas"]},
    {"id": "nina", "name": "Nina", "room": "marketing", "department": _D["marketing"], "role": "Agente de Marketing",
     "responsibilities": "Cria campanhas, textos, materiais, apresentações, estratégias e conteúdos personalizados.", "tools": ["crm_busca", "materiais", "base_conhecimento"]},
    {"id": "caio", "name": "Caio", "room": "marketing", "department": _D["marketing"], "role": "Designer de Materiais",
     "responsibilities": "Planeja cards, artes para WhatsApp, banners e apresentações (geração de imagem depende de provedor configurado).", "tools": ["materiais"]},
]
AGENT_BY_ID = {a["id"]: a for a in AGENTS}


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(grupo|group|ltda|s/?a|concessionaria|concessionarias)\b", " ", s)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def clean(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    doc.pop("_id", None)
    for k, v in list(doc.items()):
        if isinstance(v, datetime) and v.tzinfo is None:
            doc[k] = v.replace(tzinfo=timezone.utc)
    return doc


async def audit(ws: str, user: dict | None, action: str, entity: str, entity_id: str, detail: str = "") -> None:
    await db.audit.insert_one({"id": new_id(), "ws": ws, "user": (user or {}).get("email", "sistema"),
                               "action": action, "entity": entity, "entity_id": entity_id,
                               "detail": detail[:500], "at": now()})


async def notify(ws: str, title: str, body: str = "", link: str = "", user_id: str | None = None) -> None:
    await db.notifications.insert_one({"id": new_id(), "ws": ws, "user_id": user_id, "title": title[:200],
                                       "body": body[:600], "link": link, "read": False, "created_at": now()})


async def add_history(ws: str, group_id: str | None, kind: str, summary: str, user: dict | None = None, **extra) -> dict:
    doc = {"id": new_id(), "ws": ws, "group_id": group_id, "kind": kind, "summary": summary[:4000],
           "created_by": (user or {}).get("email", "sistema"), "created_at": now(),
           "date": extra.pop("date", None) or now().strftime("%Y-%m-%d"), **extra}
    await db.history.insert_one(doc)
    return clean(doc)


def local_now() -> datetime:
    """Business-local time (APP_TZ, default America/Sao_Paulo): task due dates are entered in local time."""
    import os
    from zoneinfo import ZoneInfo
    return datetime.now(ZoneInfo(os.environ.get("APP_TZ", "America/Sao_Paulo")))
