import io
import ssl

import pytest
from fastapi.testclient import TestClient
from pptx import Presentation

from lib.db import Query, connect_options
from routers.files import build_proposal_pptx
from server import app


def test_config_returns_json_when_project_mismatches(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abcdefghijklmnopqrst.supabase.co")
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres.other@test.pooler.supabase.com/postgres")
    result = TestClient(app).get("/api/config")
    assert result.status_code == 503
    assert "PostgreSQL" in result.json()["detail"]


def test_config_uses_publishable_key_without_forwarding_secrets(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abcdefghijklmnopqrst.supabase.co")
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres.abcdefghijklmnopqrst:local%40secret@test.pooler.supabase.com/postgres")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    assert connect_options()["password"] == "local@secret"
    assert connect_options()["ssl"].check_hostname
    assert connect_options()["ssl"].verify_mode == ssl.CERT_REQUIRED
    result = TestClient(app).get("/api/config")
    assert result.status_code == 200
    assert result.json()["supabase_anon_key"] == "sb_publishable_test"
    assert "local@secret" not in result.text


def test_database_filter_binds_user_input():
    query = Query()
    sql = query.where({"ws": "workspace", "name": {"$regex": "A&B", "$options": "i"}})
    assert query.args == ["workspace", "A&B"]
    assert "$1::text" in sql and "$2::text" in sql
    assert "A&B" not in sql


def test_editable_presentation_has_text_table_and_totals():
    data = build_proposal_pptx({
        "title": "Proposta de teste",
        "items": [{"product": "CRM", "description": "Descrição", "quantity": 2, "implementation": 100, "monthly": 10}],
        "discount_pct": 10,
        "validity": "30 dias",
    }, "Cliente de teste")
    presentation = Presentation(io.BytesIO(data))
    assert presentation.slides[0].shapes.title.text == "Proposta de teste"
    table = next(shape.table for shape in presentation.slides[1].shapes if shape.has_table)
    assert table.cell(1, 0).text == "CRM"
    assert "R$ 180,00" in presentation.slides[2].placeholders[1].text


@pytest.mark.parametrize("path", ["/api/groups", "/api/my-office", "/api/materials", "/api/conversations"])
def test_private_routes_require_auth(path):
    assert TestClient(app).get(path).status_code == 401


def test_research_rejects_fields_without_cited_evidence():
    from routers.research import ResearchResult, _ground_records

    url = "https://example.invalid/official"
    data = ResearchResult.model_validate({
        "group": {"name": "Grupo de teste", "cnpj": "999999"},
        "people": [
            {"name": "Pessoa de teste", "email": "inventado@example.invalid", "source_url": url, "validation": "confirmado"},
            {"name": "Registro sem fonte"},
        ],
    })
    _ground_records(data, [f"- Fonte: Pessoa de teste atua no Grupo de teste ({url})"], [{"url": url}])
    assert data.group.cnpj is None
    assert len(data.people) == 1
    assert data.people[0].email is None
    assert data.people[0].validation == "pendente"
