"""Arquivos em PostgreSQL, biblioteca de materiais e propostas comerciais com PDF."""
import io
import os
from urllib.parse import quote
from xml.sax.saxutils import escape
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from lib import ai
from lib.auth import can_write, get_user
from lib.common import add_history, audit, clean, new_id, now
from lib.db import db, encode

router = APIRouter()
MAX_MB = 25
ALLOWED = ("image/", "application/pdf", "video/", "audio/", "text/", "application/vnd.openxmlformats", "application/vnd.ms-",
           "application/msword", "application/zip", "application/json")
CATEGORIES = ["Imagem", "Logotipo", "Card de ferramenta", "Banner", "Apresentação", "Proposta", "PDF", "Documento", "Vídeo",
              "Institucional", "Case", "Template", "Referência"]


async def file_content(ws, fid):
    pool = await db.connection()
    return await pool.fetchrow("""
        SELECT m.doc->>'mime' AS mime, m.doc->>'filename' AS filename, f.content
        FROM office_prospect.material_contents f
        JOIN office_prospect.materials m USING (workspace, material_id)
        WHERE f.workspace=$1 AND f.material_id=$2
    """, ws, fid)


async def temp_file(ws: str, fid: str) -> dict | None:
    stored = await file_content(ws, fid)
    if not stored:
        return None
    mime, data = stored["mime"], stored["content"]
    if mime.startswith("application/vnd.openxmlformats-officedocument.spreadsheetml"):
        import csv
        from openpyxl import load_workbook

        stream = io.StringIO()
        writer = csv.writer(stream)
        workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        try:
            for sheet in workbook.worksheets[:3]:
                writer.writerows(sheet.iter_rows(max_row=400, max_col=50, values_only=True))
        finally:
            workbook.close()
        data, mime = stream.getvalue().encode(), "text/csv"
    return {"data": data, "mime": mime}


@router.post("/files")
async def upload(file: UploadFile = File(...), category: str = Form("Documento"), product: str = Form(""), campaign: str = Form(""),
                 segment: str = Form(""), group_id: str = Form(""), title: str = Form(""), purpose: str = Form("material"),
                 user: dict = Depends(can_write)):
    mime = file.content_type or "application/octet-stream"
    if not mime.startswith(ALLOWED):
        raise HTTPException(415, f"Tipo de arquivo não permitido: {mime}")
    data = await file.read(MAX_MB * 1024 * 1024 + 1)
    if len(data) > MAX_MB * 1024 * 1024:
        raise HTTPException(413, f"Arquivo maior que {MAX_MB} MB")
    if not data:
        raise HTTPException(400, "Arquivo vazio")
    m = {"id": new_id(), "ws": user["ws"], "filename": file.filename or "arquivo", "mime": mime, "size": len(data),
         "title": title or file.filename, "category": category if category in CATEGORIES else "Documento", "product": product,
         "campaign": campaign, "segment": segment, "group_ids": [group_id] if group_id else [], "purpose": purpose,
         "uploaded_by": user["email"], "created_at": now()}
    if group_id and not await db.groups.find_one({"id": group_id, "ws": user["ws"]}):
        raise HTTPException(404, "Grupo não encontrado neste workspace.")
    pool = await db.connection()
    async with pool.acquire() as conn, conn.transaction():
        await conn.execute("INSERT INTO office_prospect.materials(doc) VALUES ($1::jsonb)", encode(m))
        await conn.execute(
            "INSERT INTO office_prospect.material_contents(workspace, material_id, content) VALUES ($1, $2, $3)",
            user["ws"], m["id"], data,
        )
    if group_id:
        await add_history(user["ws"], group_id, "material", f"Material vinculado: {m['title']}", user)
    return clean(m)


@router.get("/materials")
async def materials(category: str = "", product: str = "", group_id: str = "", q: str = "", user: dict = Depends(get_user)):
    f: dict = {"ws": user["ws"], "purpose": "material"}
    for k, v in (("category", category), ("product", product)):
        if v:
            f[k] = v
    if group_id:
        f["group_ids"] = group_id
    if q:
        f["title"] = {"$regex": q, "$options": "i"}
    return [clean(m) for m in await db.materials.find(f).sort("created_at", -1).to_list(500)]


@router.get("/materials/categories")
async def categories():
    return CATEGORIES


class MatPatch(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    product: Optional[str] = None
    campaign: Optional[str] = None
    segment: Optional[str] = None
    group_ids: Optional[list[str]] = None


@router.patch("/materials/{mid}")
async def patch_material(mid: str, body: MatPatch, user: dict = Depends(can_write)):
    upd = body.model_dump(exclude_none=True)
    r = await db.materials.update_one({"id": mid, "ws": user["ws"]}, {"$set": upd})
    if not r.matched_count:
        raise HTTPException(404, "Material não encontrado")
    return clean(await db.materials.find_one({"id": mid}))


@router.delete("/materials/{mid}")
async def delete_material(mid: str, user: dict = Depends(can_write)):
    m = await db.materials.find_one({"id": mid, "ws": user["ws"]})
    if not m:
        raise HTTPException(404, "Material não encontrado")
    await db.materials.delete_one({"id": mid, "ws": user["ws"]})
    await audit(user["ws"], user, "delete", "material", mid, m.get("title", ""))
    return {"ok": True}


@router.get("/files/{mid}")
async def download(mid: str, user: dict = Depends(get_user), inline: bool = False):
    from fastapi import Response

    stored = await file_content(user["ws"], mid)
    if not stored:
        raise HTTPException(404, "Arquivo não encontrado")
    mime = stored["mime"]
    safe_inline = mime in {"image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"}
    disposition = "inline" if inline and safe_inline else "attachment"
    filename = quote(stored["filename"] or "arquivo", safe="")
    return Response(stored["content"], media_type=mime, headers={
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{filename}",
        "X-Content-Type-Options": "nosniff",
    })


# ------------------------------- proposals -------------------------------
class PItem(BaseModel):
    product: str
    description: str = ""
    implementation: float = 0
    monthly: float = 0
    quantity: int = 1


class ProposalIn(BaseModel):
    group_id: Optional[str] = None
    dealership_ids: list[str] = []
    title: str = Field(min_length=2, max_length=200)
    items: list[PItem] = []
    discount_pct: float = Field(default=0, ge=0, le=100)
    conditions: str = ""
    validity: str = ""
    notes: str = ""
    material_ids: list[str] = []
    status: str = "Rascunho"
    sent_at: Optional[str] = None
    response: str = ""


def totals(p: dict) -> dict:
    impl = sum(i["implementation"] * i.get("quantity", 1) for i in p["items"])
    mon = sum(i["monthly"] * i.get("quantity", 1) for i in p["items"])
    k = 1 - p.get("discount_pct", 0) / 100
    return {"implementation": impl, "monthly": mon, "implementation_final": round(impl * k, 2), "monthly_final": round(mon * k, 2)}


@router.get("/proposals")
async def list_proposals(user: dict = Depends(get_user)):
    ps = [clean(p) for p in await db.proposals.find({"ws": user["ws"]}, {"versions": 0}).sort("updated_at", -1).to_list(300)]
    names = {g["id"]: g["name"] for g in await db.groups.find({"ws": user["ws"]}, {"id": 1, "name": 1}).to_list(1000)}
    for p in ps:
        p["group_name"] = names.get(p.get("group_id"))
    return ps


@router.get("/proposals/{pid}")
async def get_proposal(pid: str, user: dict = Depends(get_user)):
    p = await db.proposals.find_one({"id": pid, "ws": user["ws"]})
    if not p:
        raise HTTPException(404, "Proposta não encontrada")
    return clean(p)


@router.post("/proposals")
async def create_proposal(body: ProposalIn, user: dict = Depends(can_write)):
    d = body.model_dump()
    p = {"id": new_id(), "ws": user["ws"], **d, "totals": totals(d), "version": 1, "versions": [{"version": 1, "data": d, "at": now()}],
         "created_by": user["email"], "created_at": now(), "updated_at": now()}
    await db.proposals.insert_one(p)
    if body.group_id:
        await add_history(user["ws"], body.group_id, "proposal", f"Proposta criada: {body.title}", user)
    p.pop("versions")
    return clean(p)


@router.put("/proposals/{pid}")
async def update_proposal(pid: str, body: ProposalIn, user: dict = Depends(can_write)):
    p = await db.proposals.find_one({"id": pid, "ws": user["ws"]})
    if not p:
        raise HTTPException(404, "Proposta não encontrada")
    d = body.model_dump()
    v = p.get("version", 1) + 1
    result = await db.proposals.update_one({"id": pid, "ws": user["ws"], "version": p.get("version", 1)}, {"$set": {**d, "totals": totals(d), "version": v, "updated_at": now()},
                                                "$push": {"versions": {"version": v, "data": d, "at": now()}}})
    if not result.matched_count:
        raise HTTPException(409, "A proposta foi atualizada. Reabra antes de salvar.")
    if body.group_id and body.status != p.get("status"):
        await add_history(user["ws"], body.group_id, "proposal", f"Proposta '{body.title}': {p.get('status')} → {body.status}", user)
    return clean(await db.proposals.find_one({"id": pid}, {"versions": 0}))


@router.delete("/proposals/{pid}")
async def delete_proposal(pid: str, user: dict = Depends(can_write)):
    await db.proposals.delete_one({"id": pid, "ws": user["ws"]})
    return {"ok": True}


def brl(v: float) -> str:
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


@router.get("/proposals/{pid}/pdf")
async def proposal_pdf(pid: str, user: dict = Depends(get_user)):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    p = await db.proposals.find_one({"id": pid, "ws": user["ws"]})
    if not p:
        raise HTTPException(404, "Proposta não encontrada")
    g = await db.groups.find_one({"id": p.get("group_id"), "ws": user["ws"]}) if p.get("group_id") else None
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=40, rightMargin=40, topMargin=36, bottomMargin=36)
    ss = getSampleStyleSheet()
    pink = colors.HexColor("#FF329B")
    h = ParagraphStyle("h", parent=ss["Title"], textColor=colors.HexColor("#8957FF"), fontSize=22)
    els = []
    logo = os.path.join(os.path.dirname(__file__), "..", "assets", "logo-ai-office.png")
    if os.path.exists(logo):
        els.append(Image(logo, width=150, height=45, kind="proportional"))
    els += [Spacer(1, 10), Paragraph(escape(p["title"]), h), Paragraph(f"Cliente: <b>{escape((g or {}).get('name', '-'))}</b> — versão {p.get('version', 1)}", ss["Normal"]), Spacer(1, 12)]
    rows = [["Solução", "Descrição", "Qtd", "Implantação", "Mensalidade"]]
    for i in p["items"]:
        rows.append([i["product"], Paragraph(escape(i.get("description", "")), ss["BodyText"]), str(i.get("quantity", 1)), brl(i["implementation"]), brl(i["monthly"])])
    t = totals(p)
    rows += [["", "Subtotal", "", brl(t["implementation"]), brl(t["monthly"])],
             ["", f"Desconto {p.get('discount_pct', 0):g}%", "", "", ""],
             ["", "Total", "", brl(t["implementation_final"]), brl(t["monthly_final"])]]
    tb = Table(rows, colWidths=[80, 200, 30, 95, 95])
    tb.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), pink), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E8CDD8")), ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                            ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    els += [tb, Spacer(1, 14)]
    for label, key in (("Condições comerciais", "conditions"), ("Validade", "validity"), ("Observações", "notes")):
        if p.get(key):
            els += [Paragraph(f"<b>{label}</b>", ss["Heading4"]), Paragraph(escape(p[key]).replace("\n", "<br/>"), ss["BodyText"])]
    doc.build(els)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="proposta-{pid[:8]}.pdf"'})


@router.post("/proposals/{pid}/email")
async def proposal_email(pid: str, user: dict = Depends(get_user)):
    p = await db.proposals.find_one({"id": pid, "ws": user["ws"]})
    if not p:
        raise HTTPException(404, "Proposta não encontrada")
    g = await db.groups.find_one({"id": p.get("group_id"), "ws": user["ws"]}) if p.get("group_id") else None
    try:
        text = await ai.ask("Você redige e-mails comerciais curtos, gentis e profissionais em português.",
                            f"Escreva o e-mail de encaminhamento da proposta '{p['title']}' para {(g or {}).get('name', 'o cliente')}. "
                            f"Soluções: {', '.join(i['product'] for i in p['items'])}. Validade: {p.get('validity') or 'não informada'}. "
                            "Não cite valores (estão no PDF anexo). Inclua assunto na primeira linha 'Assunto: ...'. Assine como [Seu nome].",
                            user["ws"], kind="proposal_email")
    except ai.AIError as e:
        raise HTTPException(502, str(e))
    return {"email": text}


def build_proposal_pptx(proposal, client_name):
    from pptx import Presentation
    from pptx.util import Inches, Pt

    presentation = Presentation()
    slide = presentation.slides.add_slide(presentation.slide_layouts[0])
    slide.shapes.title.text = proposal["title"]
    slide.placeholders[1].text = f"{client_name}\nVersão {proposal.get('version', 1)}"

    headers = ("Solução", "Descrição", "Qtd.", "Implantação", "Mensalidade")
    items = proposal["items"]
    for start in range(0, len(items), 5):
        batch = items[start:start + 5]
        slide = presentation.slides.add_slide(presentation.slide_layouts[5])
        slide.shapes.title.text = "Soluções"
        table = slide.shapes.add_table(len(batch) + 1, len(headers), Inches(0.4), Inches(1.6), Inches(9.2), Inches(4.5)).table
        for col, width in zip(table.columns, (1.65, 3.45, 0.55, 1.75, 1.8)):
            col.width = Inches(width)
        for index, header in enumerate(headers):
            table.cell(0, index).text = header
        for row, item in enumerate(batch, 1):
            values = (item["product"], item["description"], str(item["quantity"]), brl(item["implementation"]), brl(item["monthly"]))
            for col, value in enumerate(values):
                cell = table.cell(row, col)
                cell.text = value
                for paragraph in cell.text_frame.paragraphs:
                    paragraph.font.size = Pt(12)

    slide = presentation.slides.add_slide(presentation.slide_layouts[1])
    slide.shapes.title.text = "Valores comerciais"
    values = totals(proposal)
    slide.placeholders[1].text = "\n".join((
        f"Implantação: {brl(values['implementation_final'])}",
        f"Mensalidade: {brl(values['monthly_final'])}",
        f"Desconto: {proposal.get('discount_pct', 0):g}%",
    ))
    for heading, key in (("Condições comerciais", "conditions"), ("Validade", "validity"), ("Observações", "notes")):
        if proposal.get(key):
            slide = presentation.slides.add_slide(presentation.slide_layouts[1])
            slide.shapes.title.text = heading
            slide.placeholders[1].text = proposal[key]
    buffer = io.BytesIO()
    presentation.save(buffer)
    return buffer.getvalue()


@router.get("/proposals/{pid}/pptx")
async def proposal_pptx(pid: str, user: dict = Depends(get_user)):
    from fastapi import Response
    from starlette.concurrency import run_in_threadpool

    proposal = await get_proposal(pid, user)
    group = await db.groups.find_one({"id": proposal.get("group_id"), "ws": user["ws"]})
    document = await run_in_threadpool(build_proposal_pptx, proposal, (group or {}).get("name", "Proposta comercial"))
    return Response(document, media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                    headers={"Content-Disposition": f'attachment; filename="proposta-{pid[:8]}.pptx"'})
