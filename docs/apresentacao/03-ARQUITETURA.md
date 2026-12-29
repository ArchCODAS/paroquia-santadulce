# 03 — Arquitetura real e caminho das informações

## Três níveis

**Pároco:** “A secretaria cadastra uma informação uma vez. O sistema confere, guarda e mostra essa mesma informação nas páginas autorizadas.”

**Você:** O navegador não consulta o banco diretamente. React faz requisições JSON para Express; o servidor valida conteúdo, identidade e permissão; Prisma acessa o banco. A interface usa a resposta para atualizar o estado. Em uma nova consulta, páginas públicas enxergam o registro persistido elegível.

**Desenvolvedor:** “É um monólito modular de API e uma SPA separada, não microsserviços. A lógica fica distribuída entre routers e serviços; não existe uma camada formal de controllers/repositories para todos os módulos. A autorização é feita no servidor, e a filtragem pública é explícita.”

## Mapa de diretórios

| Local | Responsabilidade |
| --- | --- |
| `frontend/src/App.jsx` | Navegação por URL, sessão, estrutura pública, carregamento de módulos |
| `frontend/src/components/` | Agenda, comunidades, liturgia, publicações, autenticação, componentes visuais |
| `frontend/src/components/admin/` | Dashboard, gestores e editor de publicações |
| `frontend/src/components/member/` | Portal do fiel |
| `frontend/src/lib/api.js` | Fetch central, timeout de 15 s, erros HTTP e fim de sessão |
| `backend/server.js` | Express, CORS, limite JSON, routers, health e exceções |
| `backend/src/routes/` | Endpoints e parte das operações de negócio |
| `backend/src/middleware/auth.js` | Identificação e autorização |
| `backend/src/services/` | Regras de contribuição, comunidade, publicações, liturgia, auditoria e comunicação |
| `backend/src/db.js` | Cliente Prisma compartilhado |
| `backend/prisma/` | Schema, migrations e seed |
| `backend/test/`, `e2e/` | Regras/API/persistência e jornadas no navegador |
| `scripts/` | Desenvolvimento, banco Windows isolado e infraestrutura E2E |

## Diagrama do sistema

```mermaid
flowchart TD
  U[Visitante / fiel / secretaria] --> R[React SPA]
  R -->|HTTP JSON; Bearer nas operações privadas| E[Express /api]
  E --> M[Autenticação e permissões]
  M --> V[Validação e regras nos routers/serviços]
  V --> P[Prisma Client]
  P --> DB[(MySQL compatível / MariaDB local)]
  V --> A[Trilha de auditoria]
  A --> P
  E --> L[Serviço de liturgia: cache Map e inFlight]
  L --> D[API Dancrf V2]
  V --> MAIL[SMTP / gateway SMS configurados]
  R --> MAP[Mapa OpenStreetMap sob demanda]
  S[Express siteRoutes opcional] -->|HTML com metadados e assets do build| R
  S -->|Comunidades/publicações elegíveis| P
```

Frontend não recebe a URL de conexão do banco. Variáveis `VITE_` são públicas no build; configuração de credenciais pertence ao backend. Em desenvolvimento, Vite encaminha `/api` à porta local configurada. Em produção, pode haver proxy reverso ou o modo Express que serve `frontend/dist` quando `PUBLIC_SITE_ORIGIN` é configurado.

## Fluxo concreto: criar uma missa

```mermaid
sequenceDiagram
  actor S as Secretaria
  participant UI as Dashboard.jsx
  participant API as agenda.js
  participant AUTH as auth.js middleware
  participant DB as Prisma / MariaDB
  participant F as Portal público
  S->>UI: Preenche celebração, horário e comunidade
  UI->>API: POST /api/admin/agenda + Bearer
  API->>AUTH: staffOnly
  AUTH-->>API: ADMIN/SECRETARY autorizado
  API->>API: eventData / agendaData / parseEventDate
  API->>DB: Transação: validar vínculo, criar evento e auditoria
  DB-->>API: Registro persistido
  API-->>UI: 201 com evento
  F->>API: GET /api/agenda?month=AAAA-MM
  API->>DB: Apenas publicados não cancelados no período
  DB-->>API: Eventos com relações
  API-->>F: JSON público sem informações privadas
```

Arquivos: [Dashboard](../../frontend/src/components/admin/Dashboard.jsx), [agenda](../../backend/src/routes/agenda.js), [validação](../../backend/src/utils.js), [fuso](../../backend/src/parish-time.js), [permissões](../../backend/src/middleware/auth.js), [agenda pública](../../frontend/src/components/MonthlyAgenda.jsx). O cancelamento força `published=false`. Novo vínculo exige comunidade ativa; divulgação exige comunidade publicada. Registros antigos sem local recebem tratamento de compatibilidade, não são automaticamente atribuídos à matriz.

## Fluxo concreto: agendar uma notícia

O editor envia blocos controlados à API; `publicationData` valida estrutura e datas; a rota salva registro e vínculos. `publicPublicationWhere(now)` exige status elegível, `publishAt <= now` e expiração futura ou inexistente. Assim a publicação agendada aparece quando uma consulta ocorre após o horário, sem depender de cron ativo. Isso não é transmissão instantânea para todas as abas: uma página já aberta depende de sua estratégia de recarregamento/consulta.

Arquivos: [editor](../../frontend/src/components/admin/PublicationEditor.jsx), [serviço](../../backend/src/services/publications.js), [rotas](../../backend/src/routes/publications.js), [portal](../../frontend/src/components/Publications.jsx).

## Conceitos ligados ao projeto

| Conceito | Aqui significa | Frase oral |
| --- | --- | --- |
| Frontend | React e CSS executados/renderizados pelo navegador | “É a parte com que o usuário interage.” |
| Backend | Processo Node/Express que decide e persiste operações | “É quem verifica se a ação é permitida.” |
| API / endpoint | Contrato HTTP, como `GET /api/agenda` | “É a porta de comunicação entre tela e servidor.” |
| HTTP / JSON | Protocolo da solicitação e formato de dados | “A tela pede os dados e recebe uma estrutura organizada.” |
| Cliente / servidor | Navegador solicitante / API que atende | “Não confiamos numa permissão só porque a tela escondeu um botão.” |
| ORM | Prisma traduz operações em consultas relacionais | “Ajuda a acessar o banco, sem dispensar regras e validações.” |
| Middleware | Função intermediária, como `staffOnly` | “Antes da ação, ela confere quem está pedindo.” |
| Validação | Verificação de tipos, limites, datas, relações e estados | “O servidor rejeita informação inválida mesmo se a tela for burlada.” |
| Cache | Map de liturgia reutiliza resposta da mesma data | “Evita consultar a fonte toda vez; esse cache se perde ao reiniciar.” |
| Ambiente | Variáveis controlam origens, conexão e fornecedores | “Separamos configuração do código, mantendo segredos fora da interface.” |

## Renderização, SEO e limites arquiteturais

A SPA usa `window.history.pushState`/`popstate`, não React Router. Componentes lazy incluem secretaria, fiel, liturgia e publicações. `site.js` monta título, descrição, Open Graph, canonical e JSON-LD no HTML entregue, mas não renderiza o corpo inteiro dos componentes React no servidor: não confundir isso com SSR completo.

`/sitemap.xml` inclui páginas públicas, comunidades visíveis e publicações elegíveis. `/secretaria` e `/fiel` recebem `noindex` no modo Express; Vite possui cabeçalhos correspondentes de desenvolvimento. Hosts estáticos precisam configuração própria. SEO preparado não garante indexação pelo Google.

Transações serializáveis e revisão `expectedUpdatedAt` ajudam a impedir perda de edição nos módulos. Em agenda/comunidades há compatibilidade com cliente que omite a revisão; não prometa bloqueio universal. Não há WebSocket ou fila distribuída identificado nesta arquitetura. Não há evidência de implantação em cluster, CI/CD hospedado ou observabilidade centralizada.
