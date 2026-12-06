# Status do AI OFFICE PROSPECT

## Funcionalidades e alterações

- A interface existente mantém as rotas do escritório coletivo 3D, escritório particular, CRM, pipeline, mapa, pesquisa, agentes, tarefas, abordagens, materiais, catálogo e propostas. Os escritórios são carregados sob demanda em rotas separadas.
- Persistência PostgreSQL em schema privado, com índices e relacionamentos para grupos, histórico, mensagens e arquivos. Upload grava metadados e conteúdo na mesma transação. A conexão usa asyncpg com TLS verificado e lê o .env da raiz. O adaptador SQL preserva os formatos usados pelos clientes das rotas.
- Supabase Auth preservado. O acesso inicial depende de convite para e-mail confirmado ou inclusão explícita em APP_ADMIN_EMAILS. Foram retiradas a lista fixa de administradores e a importação legada.
- Ollama integrado diretamente. Gemini e OpenAI requerem seleção e autorização explícita via AI_ALLOW_CLOUD_GENERATION. A pesquisa usa Tavily após ativação em TAVILY_ENABLED e confirmação de que a cobrança excedente está desativada no provedor. A resposta inclui URLs das fontes. A checagem automática de evidências é parcial.
- Propostas exportam PDF e PPTX com elementos editáveis. A edição continua no formulário existente.
- Ponto de recuperação em .recovery/pre-postgres/, ignorado pelo Git. O workspace recebido veio sem metadados Git.

## Execução

1. No .env da raiz, configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e DATABASE_URL do novo projeto. Use a URL oficial do banco direto ou do pooler, com a referência no usuário do pooler. Use APP_ADMIN_EMAILS apenas com e-mails expressamente autorizados.
2. Na raiz, execute **backend/.venv/bin/python backend/migrate.py --project-ref REFERÊNCIA_DO_PROJETO_NOVO**.
3. Inicie o backend na raiz com **backend/.venv/bin/python -m uvicorn --app-dir backend server:app --host 127.0.0.1 --port 8001**.
4. No frontend, execute **npm run dev**. Acesse [http://127.0.0.1:3000](http://127.0.0.1:3000). O Vite encaminha /api para a porta 8001.
5. Para IA, mantenha o Ollama local em execução com OLLAMA_MODEL=qwen2.5:3b. O modelo opera com texto, PDFs com texto extraível e planilhas convertidas para CSV. Imagens e áudio dependem de capacidades adicionais.
6. Execute **.venv/bin/python -m pytest -q** em backend e **npm run build** em frontend.

O certificado público CA do Supabase está incluído. Use DATABASE_CA_FILE para configurar outra versão aprovada da CA quando necessário. [Documentação do Supabase sobre TLS](https://supabase.com/docs/guides/platform/ssl-enforcement).

## Publicação futura

Netlify tem configuração de build e fallback para a SPA. Acrescente a regra de proxy /api/* para o backend hospedado antes do fallback. Hospede o FastAPI em um serviço Python com acesso PostgreSQL TLS. Configure a origem publicada em CORS_ORIGINS e cadastre URLs de confirmação e recuperação no Supabase Auth. Use uma instância do FastAPI para o agendador atual. Num servidor remoto, a geração exige Ollama disponível no mesmo host ou um provedor autorizado. Os arquivos contam para a capacidade PostgreSQL do Supabase.

## Arquivos alterados

- Backend: server.py, lib/{db,auth,ai,common}.py, routers/{agents,core,crm,files,research}.py, migrate.py, migrations/001_initial.sql, certs/supabase-prod-ca-2021.crt, requirements*.txt e tests/test_regressions.py.
- Frontend: vite.config.ts, package.json, package-lock.json, src/lib/supabase.ts, src/pages/{Library,Login}.tsx e public/_redirects.
- Raiz: README.md, AGENTS.md, STATUS-PROJETO.md, .gitignore e netlify.toml.

## Verificação e pendências

- A migration foi executada em PostgreSQL embarcado, em memória. As rotas de CRM, dashboard, tarefas, materiais, arquivo, proposta, PDF, PPTX, notificações, histórico do chat e escritório particular foram chamadas com sessões de teste. O teste verificou acesso negado entre dois workspaces. Esse ensaio substitui a verificação do token Supabase por usuários do teste.
- Ollama local respondeu via CLI e via rota de chat. A conexão entre Vite e FastAPI na porta 8001 retornou JSON válido ao detectar referências Supabase diferentes.
- A migration 001 foi aplicada no novo Supabase após confirmação. SELECT 1 passou com verificação de cadeia e nome TLS, 22 tabelas têm RLS e a função authenticated ficou sem USAGE no schema privado. A chave pública passou no endpoint de configuração do Auth novo, e SUPABASE_URL foi atualizada no .env. /api/config respondeu HTTP 200 diretamente e pelo Vite. A página de login respondeu HTTP 200.
- Ainda falta validar em uma sessão real o cadastro, login, confirmação de e-mail, recuperação, convites e sincronização entre dispositivos.
- Pendente de verificação: pesquisa com Tavily ativo, rotinas completas dos agentes e do agendador, abordagens para todos os canais, exportações com materiais reais, visualização dos escritórios e do mapa em sessão autenticada, e validação de permissões com usuários reais. A suíte Playwright original não tinha cenários.
- A consulta de metadados dos modelos configurados de Gemini e OpenAI respondeu HTTP 200. Geração nesses serviços, n8n e Trello seguem sem teste. O catálogo editável alimenta o seletor das propostas e o contexto de abordagens. Alguns filtros ainda exibem categorias fixas. O armazenamento de anexos permite acesso autenticado, e a experiência multimodal ainda depende do formato e do provedor.
- A implantação, o push e a importação de dados antigos permanecem fora dos ambientes alterados.
- O build do frontend passou. O pytest passou em 9 testes de regressão.
- O primeiro administrador depende do e-mail explicitamente autorizado para APP_ADMIN_EMAILS.
