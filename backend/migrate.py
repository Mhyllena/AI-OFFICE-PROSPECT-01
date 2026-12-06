"""Apply this project's migrations after confirming the new Supabase reference."""
import argparse
import asyncio

import asyncpg

from lib.db import BACKEND, connect_options


async def migrate(reference):
    options = connect_options(reference)
    conn = await asyncpg.connect(**options)
    try:
        async with conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(1174073188)")
            await conn.execute("CREATE SCHEMA IF NOT EXISTS office_prospect")
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS office_prospect.schema_migrations (
                    version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
                )
            """)
            for migration in sorted((BACKEND / "migrations").glob("*.sql")):
                if not await conn.fetchval("SELECT 1 FROM office_prospect.schema_migrations WHERE version=$1", migration.name):
                    await conn.execute(migration.read_text())
                    await conn.execute("INSERT INTO office_prospect.schema_migrations(version) VALUES($1)", migration.name)
                    print(f"Migration aplicada: {migration.name}")
    finally:
        await conn.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-ref", required=True)
    try:
        asyncio.run(migrate(parser.parse_args().project_ref))
    except RuntimeError as exc:
        parser.exit(1, f"{exc}\n")
    except Exception as exc:
        parser.exit(1, f"Falha ao aplicar migrations ({type(exc).__name__}).\n")
