# AI OFFICE PROSPECT

Plataforma de prospecção e CRM em React/TypeScript, com escritórios 3D, agentes assistidos por IA e backend FastAPI. A persistência usa PostgreSQL do Supabase, e o login usa Supabase Auth.

Consulte [STATUS-PROJETO.md](STATUS-PROJETO.md) para configuração do banco, migrations, execução local, testes, publicação e pendências.

## Estrutura

- **frontend/** contém a interface Vite. Em desenvolvimento, encaminha as chamadas /api à porta 8001.
- **backend/** contém as rotas FastAPI, o adaptador PostgreSQL, o comando de migrations e os testes.
- **tests/** contém a configuração Playwright original.

O backend carrega o arquivo .env da raiz. As credenciais devem ficar nesse arquivo local ou nas variáveis de ambiente do serviço de hospedagem.
