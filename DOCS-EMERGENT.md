# AI OFFICE PROSPECT — configuração, testes e pendências (Emergent)
## Arquitetura
- frontend/ (Vite + React 19 + TS): escritório 3D original (src/game, 13 ambientes, 17 personagens, modelos GLB originais em public/models) embutido sem iframe; interface comercial portada para React com a identidade Lovable.
- backend/ (FastAPI): routers core, crm, research, agents, files. Variáveis: veja backend/.env.example. Chaves privadas só no backend.
- Banco: MongoDB do Emergent (isolado). Supabase: somente autenticação + leitura única (importação) da tabela tabela legada configurável. Nenhuma escrita/migração no Supabase.
## Estratégia de migração (não executada)
Para voltar a persistir no Supabase: criar tabelas espelhando as coleções (groups, dealerships, contacts, history, tasks…) com coluna workspace_id + RLS por membership, exportar Mongo (mongoexport) e importar. Requer sua autorização.
## Testes executados (resumo)
Auth (login, reload/persistência, logout, rotas sem token → 401, outro workspace → 404), pesquisa real do Grupo Perkal (5 unidades Chevrolet/MS, 3 gestores, Syonet/Movisis, pendências), re-pesquisa sem duplicidade, CRM (etapa, histórico), mapa (marcadores geocodificados, filtro UF, ficha pelo mapa), agentes (delegação real → aguardando aprovação), chat com ferramentas, proposta com desconto + PDF, upload GridFS, Meu Escritório (avatar, estilo, objeto, salvar, recarregar, isolamento entre usuários), mobile 390px.
## Dependências pendentes
- TAVILY_API_KEY atual retorna 401 (inválida) — pesquisa usa Google Search via Gemini.
- OAuth Google/Microsoft/Apple: habilitar no painel Supabase (Auth → Providers) antes de exibir botões.
- Google Calendar/Outlook, WhatsApp Business, e-mail transacional, geração de imagens, transcrição dedicada, Trello, n8n: não configurados.
- Exportação PPTX: não implementada.
