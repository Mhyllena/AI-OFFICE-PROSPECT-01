"""PostgreSQL persistence for the existing API document shapes."""
import asyncio
import json
import os
import re
import ssl
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

import asyncpg
from dotenv import load_dotenv

BACKEND = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND.parent / ".env")

TABLES = set("""
    status_checks members invites groups dealerships contacts history tasks research_jobs
    search_cache conversations messages materials proposals notifications my_office ai_usage
    audit approaches knowledge integration_tests
""".split())
UPSERT_KEYS = {
    "members": ("user_id",),
    "invites": ("email",),
    "my_office": ("user_id",),
    "integration_tests": ("ws", "key"),
}


def connect_options(project_ref=None):
    url = urlsplit(os.environ.get("DATABASE_URL", ""))
    auth = urlsplit(os.environ.get("SUPABASE_URL", ""))
    host, auth_host = url.hostname or "", auth.hostname or ""
    user = unquote(url.username or "")
    if project_ref is None:
        if auth.scheme != "https" or not re.fullmatch(r"[a-z0-9]{20}\.supabase\.co", auth_host):
            raise RuntimeError("Configure a URL HTTPS do Supabase Auth.")
        project_ref = auth_host.removesuffix(".supabase.co")
    direct = host == f"db.{project_ref}.supabase.co"
    pooler = host.endswith(".pooler.supabase.com") and user.endswith(f".{project_ref}")
    if not re.fullmatch(r"[a-z0-9]{20}", project_ref) or not (direct or pooler):
        raise RuntimeError("DATABASE_URL precisa apontar para o projeto Supabase confirmado.")
    tls = ssl.create_default_context(cafile=os.environ.get("DATABASE_CA_FILE") or (BACKEND / "certs" / "supabase-prod-ca-2021.crt"))
    return dict(host=host, port=url.port or 5432, user=user, password=unquote(url.password or ""),
                database=unquote(url.path.lstrip("/")) or "postgres", ssl=tls, timeout=20,
                statement_cache_size=0)


def encode(value):
    def datetime_value(item):
        if isinstance(item, datetime):
            return item.astimezone(timezone.utc).isoformat(timespec="microseconds")
        raise TypeError(type(item).__name__)
    return json.dumps(value, ensure_ascii=False, default=datetime_value, allow_nan=False)


def field(key, text=False):
    if not re.fullmatch(r"[a-z_][a-z_0-9]*", key):
        raise ValueError("Campo PostgreSQL inválido")
    return f"(doc {'->>' if text else '->'} '{key}')"


class Query:
    def __init__(self):
        self.args = []

    def bind(self, value, kind):
        self.args.append(value)
        return f"${len(self.args)}::{kind}"

    def where(self, filters):
        clauses = []
        for key, value in (filters or {}).items():
            if key in ("$or", "$and"):
                join = " OR " if key == "$or" else " AND "
                clauses.append("(" + join.join(self.where(sub) for sub in value) + ")")
                continue
            top, _, nested = key.partition(".")
            expr = field(top)
            if nested:
                expr = f"jsonb_path_query_array(doc, {self.bind(f'$.{top}[*].{nested}', 'jsonpath')})"
            if isinstance(value, dict) and any(k.startswith("$") for k in value):
                clauses.extend(self.operator(expr, op, val, value) for op, val in value.items() if op != "$options")
            elif key in UPSERT_KEYS.get("integration_tests", ()) or key in {"id", "user_id", "email", "group_id", "conversation_id", "slug"}:
                clauses.append(f"{field(key, True)} = {self.bind(value, 'text')}" if isinstance(value, str) else self.equal(expr, value))
            else:
                clauses.append(self.equal(expr, value))
        return " AND ".join(clauses) or "TRUE"

    def equal(self, expr, value):
        if value is None:
            return f"({expr} IS NULL OR {expr} = 'null'::jsonb)"
        param = self.bind(encode(value), "jsonb")
        return f"COALESCE(({expr} = {param} OR (jsonb_typeof({expr}) = 'array' AND {expr} @> jsonb_build_array({param}))), FALSE)"

    def operator(self, expr, op, value, spec):
        if op == "$ne":
            return f"NOT ({self.equal(expr, value)})"
        if op in ("$in", "$nin"):
            combined = "(" + (" OR ".join(self.equal(expr, item) for item in value) or "FALSE") + ")"
            return f"NOT {combined}" if op == "$nin" else combined
        if op == "$regex":
            regex = self.bind(value, "text")
            match = "~*" if spec.get("$options") == "i" else "~"
            items = f"CASE WHEN jsonb_typeof({expr}) = 'array' THEN {expr} ELSE jsonb_build_array({expr}) END"
            return f"EXISTS (SELECT 1 FROM jsonb_array_elements_text({items}) AS x(value) WHERE x.value {match} {regex})"
        symbol = {"$gte": ">=", "$gt": ">", "$lt": "<", "$lte": "<="}[op]
        return f"(jsonb_typeof({expr}) <> 'null' AND {expr} {symbol} {self.bind(encode(value), 'jsonb')})"


@dataclass
class WriteResult:
    matched_count: int = 0
    deleted_count: int = 0


class Cursor:
    def __init__(self, collection, filters, projection=None, group=None):
        self.collection, self.filters, self.projection = collection, filters, projection
        self.group = group
        self.order = []

    def sort(self, key, direction=None):
        self.order = key if isinstance(key, list) else [(key, direction)]
        return self

    async def to_list(self, length):
        query = Query()
        condition = self.collection.condition(query, self.filters)
        select = "doc"
        suffix = ""
        if self.group:
            key = self.group["_id"]
            if isinstance(key, dict):
                pairs = ", ".join(f"{query.bind(name, 'text')}, {field(path[1:])}" for name, path in key.items())
                expr = f"jsonb_build_object({pairs})"
            else:
                expr = field(key[1:])
            select = f"jsonb_build_object('_id', {expr}, 'n', count(*)) AS doc"
            suffix = " GROUP BY " + expr
        elif self.order:
            suffix = " ORDER BY " + ", ".join(
                f"{field(name, True)} {'DESC' if direction == -1 else 'ASC'} NULLS LAST"
                for name, direction in self.order
            )
        if length is not None:
            suffix += f" LIMIT {query.bind(length, 'integer')}"
        pool = await db.connection()
        rows = await pool.fetch(f"SELECT {select} FROM {self.collection.table} WHERE {condition}{suffix}", *query.args)
        docs = [json.loads(row["doc"]) for row in rows]
        if self.projection:
            included = {key for key, value in self.projection.items() if value}
            excluded = {key for key, value in self.projection.items() if not value}
            return [{key: value for key, value in doc.items() if key not in excluded and (not included or key in included)} for doc in docs]
        return docs

    async def __aiter__(self):
        for row in await self.to_list(None):
            yield row


class Collection:
    def __init__(self, name):
        self.name = name
        self.table = f"office_prospect.{name}"

    def condition(self, query, filters):
        condition = query.where(filters)
        if self.name == "search_cache":
            condition += " AND doc->>'at' >= to_char(now() AT TIME ZONE 'UTC' - interval '1 day', 'YYYY-MM-DD\"T\"HH24:MI:SS.US') || '+00:00'"
        if self.name == "research_jobs":
            condition += " AND doc->>'created_at' >= to_char(now() AT TIME ZONE 'UTC' - interval '3 days', 'YYYY-MM-DD\"T\"HH24:MI:SS.US') || '+00:00'"
        return condition

    def find(self, filters=None, projection=None):
        return Cursor(self, filters, projection)

    async def find_one(self, filters, projection=None):
        rows = await self.find(filters, projection).to_list(1)
        return rows[0] if rows else None

    def aggregate(self, pipeline):
        match, group = pipeline
        return Cursor(self, match["$match"], group=group["$group"])

    async def count_documents(self, filters):
        query = Query()
        condition = self.condition(query, filters)
        pool = await db.connection()
        return await pool.fetchval(f"SELECT count(*) FROM {self.table} WHERE {condition}", *query.args)

    async def insert_one(self, doc):
        pool = await db.connection()
        await pool.execute(f"INSERT INTO {self.table} (doc) VALUES ($1::jsonb)", encode(doc))

    async def insert_many(self, docs):
        pool = await db.connection()
        await pool.executemany(f"INSERT INTO {self.table} (doc) VALUES ($1::jsonb)", [(encode(doc),) for doc in docs])

    async def update_one(self, filters, update, upsert=False):
        if upsert:
            keys = UPSERT_KEYS[self.name]
            values = {**filters, **update.get("$setOnInsert", {}), **update["$set"]}
            target = ", ".join(field(key, True) for key in keys)
            pool = await db.connection()
            condition = " WHERE stored.doc->>'ws' = EXCLUDED.doc->>'ws'" if self.name == "invites" else ""
            result = await pool.execute(
                f"INSERT INTO {self.table} AS stored (doc) VALUES ($1::jsonb) ON CONFLICT ({target}) "
                f"DO UPDATE SET doc = stored.doc || $2::jsonb{condition}", encode(values), encode(update["$set"]),
            )
            return WriteResult(matched_count=int(result.split()[-1]))
        return await self._write(filters, update, one=True)

    async def update_many(self, filters, update):
        return await self._write(filters, update)

    async def delete_one(self, filters):
        return await self._write(filters, one=True)

    async def delete_many(self, filters):
        return await self._write(filters)

    async def _write(self, filters, update=None, one=False):
        query = Query()
        condition = self.condition(query, filters)
        if one:
            condition = f"row_id = (SELECT row_id FROM {self.table} WHERE {condition} ORDER BY row_id LIMIT 1) AND ({condition})"
        pool = await db.connection()
        if update is None:
            result = await pool.execute(f"DELETE FROM {self.table} WHERE {condition}", *query.args)
            return WriteResult(deleted_count=int(result.split()[-1]))
        expr = f"doc || {query.bind(encode(update.get('$set', {})), 'jsonb')}"
        for key, item in update.get("$push", {}).items():
            target = field(key)
            value = query.bind(encode([item]), "jsonb")
            expr = f"({expr}) || jsonb_build_object('{key}', COALESCE({target}, '[]'::jsonb) || {value})"
        result = await pool.execute(f"UPDATE {self.table} SET doc = {expr} WHERE {condition}", *query.args)
        return WriteResult(matched_count=int(result.split()[-1]))


class Database:
    pool = None

    def __getattr__(self, name):
        if name in TABLES:
            return Collection(name)
        raise AttributeError(name)

    async def connection(self):
        if self.pool is None:
            from fastapi import HTTPException
            raise HTTPException(503, "Banco do projeto indisponível. Confira a configuração e as migrations.")
        return self.pool

    async def open(self):
        pool = await asyncpg.create_pool(**connect_options(), min_size=1, max_size=4, command_timeout=30)
        try:
            if not await pool.fetchval("SELECT to_regclass('office_prospect.schema_migrations') IS NOT NULL"):
                raise RuntimeError("Migrations ainda não aplicadas.")
        except BaseException:
            await pool.close()
            raise
        self.pool = pool

    async def close(self):
        if self.pool:
            pool, self.pool = self.pool, None
            await asyncio.wait_for(pool.close(), timeout=10)


db = Database()
