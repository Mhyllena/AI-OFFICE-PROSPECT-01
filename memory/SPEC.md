# AI OFFICE PROSPECT — living spec
AI Office Prospect commercial prospecting platform (pt-BR). Port of the Lovable/Netlify project (3D office in src/game + vanilla "commercial" UI) to
Vite React 19 + FastAPI + MongoDB on Emergent. Visual identity preserved (Lovable palette, dark graphite/neon + light pink, Plus Jakarta Sans).

## Auth & roles
- Supabase Auth (existing production project): email/password, signup with e-mail confirmation, password recovery/reset, session persistence.
  Frontend gets URL+publishable key from GET /api/config; sends `Authorization: Bearer <supabase access token>`; backend verifies via Supabase /auth/v1/user.
- Mongo `members` (user_id, email, ws, role admin|gestor|colaborador|visualizador, status active|pending|blocked).
  ADMIN_EMAILS → admin of workspace "main". Invited e-mails (`invites`) join the inviter's ws. Everyone else = pending (no data) until an admin authorizes.
- Every data query filters by `ws` (workspace isolation). Personal office filtered by user_id.
- Supabase is never written by the app (only read-only one-time import of tabela legada configurável 'main' leads/tasks into Mongo ws "main").

## Data (Mongo collections, all with `ws`)
groups (lead/grupo, stage, hq, brands, technologies, opportunities, pending, validated_fields, logo_url), dealerships (group_id, geo lat/lng only when address geocoded by OSM, geo_precision),
contacts, history, tasks (manual + agent tasks; status/approval/depends_on/result/error/due local time America/Sao_Paulo), research_jobs (TTL 3 days, holds evidence), search_cache (TTL 1 day),
conversations/messages, approaches, proposals (versions, PDF), materials + GridFS bucket `files`, knowledge, notifications, integration_tests, my_office, ai_usage, audit, meta.

## Key flows
- Research: POST /api/research → background: 2× Gemini 3 Flash + Google Search grounding (+Tavily if key valid) → structuring call → Pydantic ResearchResult validation → merge_into_crm (dedupe by slug/city/address, preserves manually validated fields) → logo from official site (no favicon) → Nominatim geocode → notification.
- Agents: 17 characters (lib/common.py AGENTS). Tasks run async with LLM + function tools (buscar_crm, detalhe_lead, pesquisar_web, pesquisar_e_cadastrar, criar_tarefa, listar_tarefas, atualizar_etapa, registrar_historico, base_conhecimento). Result → "Aguardando aprovação" → approve/reject/changes/forward/retry. /api/flows/prospect chains 7 agents. 3D bubbles mirror real statuses (demo loop disabled).
- Chat (/chat) with history, agent selection, attachments (images/PDF/xlsx/csv/audio via Gemini), edit/regenerate, real tool actions.
- Scheduler loop (60s): reminders 30 min before due + overdue notifications. Restart recovery re-queues agent tasks.
- Map: SVG Brazil (from original project) + markers only for geocoded units, clustering, filters.
- Meu Escritório: per-user R3F room, avatar, catalog (~34 procedural 3D objects), 8 presets, decorate mode (drag/rotate/color/scale/duplicate/remove/undo/redo, grid, collision), functional objects → modules. Saved via PUT /api/my-office.
