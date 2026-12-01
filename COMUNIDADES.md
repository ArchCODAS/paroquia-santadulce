# Comunidades paroquiais

O cadastro de Comunidades usa a API Express, Prisma e MariaDB do projeto. O site público e o painel React consultam a mesma base. A agenda continua usando `AgendaEvent` como fonte das celebrações. O horário de Brasília vale tanto para a agenda quanto para os horários habituais.

## Cadastro e operação

1. Acesse `/secretaria` diretamente com uma conta autorizada e abra **Comunidades**.
2. Em **Nova comunidade**, preencha nome, slug e tipo. O painel sugere o slug pelo nome. Cadastre a matriz como **Igreja matriz**, com prioridade no diretório público. Existe uma única matriz cadastrada, inclusive em registros inativos ou arquivados. Para transferir essa identificação, revise o tipo do cadastro anterior.
3. Acrescente apenas dados confirmados. Informe a data anual do padroeiro no formato MM-DD e preencha latitude e longitude juntas. Use contatos institucionais autorizados. Em **Fotografias**, a primeira foto é a principal. Informe o endereço HTTPS de uma imagem autorizada ou um arquivo institucional já publicado em `frontend/public/community/`, usando na interface o caminho `/community/nome.webp`. Preencha o texto alternativo.
4. Em **Horários habituais das missas**, preencha dia, hora e frequência. As datas de vigência são opcionais. O site distingue o horário habitual de uma ocorrência confirmada. As ocorrências são cadastradas na **Agenda**.
5. Salve e use **Mais ações → Publicar** depois de conferir os dados. O formulário cria a comunidade ativa e privada. A lista administrativa concentra as ações de status e publicação. O site lista somente comunidades ativas e publicadas. Alterar o slug altera o endereço público, portanto atualize os links externos se já tiver compartilhado a URL.
6. Na **Agenda**, selecione uma comunidade ativa ou **Outro local**. O segundo caso exige nome e endereço. É possível criar um evento a partir de um dia no calendário. Para publicar um evento vinculado a uma comunidade, publique primeiro o cadastro do local.
7. Ao desativar ou arquivar, confira o aviso sobre eventos futuros e revise os vínculos na agenda. Os eventos preservam seu histórico. Eventos que continuam publicados na agenda geral exibem **Local em confirmação** enquanto seu cadastro associado estiver oculto. Um evento cancelado sai da programação pública e permanece disponível para consulta administrativa. Restaurá-lo devolve o estado de rascunho.

Os eventos anteriores à migração continuam com o estado de publicação anterior e aparecem na área administrativa com o filtro **Local pendente**. Identifique o local e classifique esses eventos à medida que houver confirmação.

## Banco de dados e contratos

A migração [20261201160000_parish_communities](backend/prisma/migrations/20261201160000_parish_communities/migration.sql) é aditiva. Acrescenta `Community`, `CommunityImage`, `CommunityMassSchedule` e os campos de classificação, cancelamento e local em `AgendaEvent`. O vínculo usa chave estrangeira com exclusão restrita. A matriz tem chave única no banco. A API valida a exclusividade entre os tipos de local e usa transações para preservar publicação, vínculo e auditoria.

No primeiro ensaio, o MariaDB rejeitou uma restrição que referenciava uma coluna com atualização em cascata. A versão final mantém a chave estrangeira, verifica o par de campos do local externo no banco e aplica a exclusividade dos vínculos na API. A base isolada de integração foi completada com as instruções faltantes, sem apagar registros. A migração final inteira foi aplicada nas bases locais de desenvolvimento e navegador.

| Rota | Comportamento |
| --- | --- |
| `/comunidades` | Diretório público priorizado pela matriz, com próxima celebração publicada quando houver |
| `/comunidades/:slug` | Informações, localização, galeria, horários habituais e até 30 próximos eventos publicados |
| `/agenda?community=<slug>&kind=<tipo>` | Agenda geral por mês, com filtros opcionais |
| `/secretaria` | Acesso direto ao painel. A navegação pública oferece Área do fiel |
| `GET /api/communities` e `GET /api/communities/:slug` | Consultas públicas. Uma comunidade privada, desativada, arquivada ou inexistente retorna 404 no detalhe |
| `GET /api/admin/communities` | Busca e filtros paginados por nome, tipo e status |
| `GET /api/admin/communities/options` e `GET /api/admin/communities/:id` | Locais ativos disponíveis na agenda e detalhe administrativo |
| `POST /api/admin/communities` e `PATCH /api/admin/communities/:id` | Cadastro, edição e operações de status e visibilidade auditadas |
| `GET /api/agenda` e `GET, POST, PATCH /api/admin/agenda...` | Agenda existente com local, tipo e cancelamento. Novos eventos exigem local |

Secretaria e Administração usam as permissões de equipe existentes. Fiéis e visitantes continuam sem acesso aos endpoints administrativos. A edição de fotos usa links e caminhos institucionais. O projeto ainda carece de armazenamento de arquivos para upload direto, e este módulo não adiciona um serviço externo obrigatório. O mapa do OpenStreetMap é carregado apenas após solicitação, com atribuição. O botão de rota usa o link cadastrado ou uma URL de direções com o endereço ou coordenadas disponíveis. [OpenStreetMap e atribuição](https://www.openstreetmap.org/copyright) · [URLs do Google Maps](https://developers.google.com/maps/documentation/urls/get-started)

## Execução e publicação

```powershell
pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database dev
npm run dev:local
```

Para geração de metadados no HTML inicial, compile o frontend e configure `PUBLIC_SITE_ORIGIN` no ambiente da API com a origem pública HTTPS. Sirva as páginas e o `/sitemap.xml` a partir do Express. Nesse modo, o servidor entrega título, descrição, URL canônica, Open Graph, imagem de compartilhamento quando cadastrada, dados estruturados do local e resposta 404 real para detalhes indisponíveis. O sitemap usa apenas as comunidades públicas. As rotas autenticadas recebem `X-Robots-Tag: noindex, nofollow`.

Em hospedagem estática, encaminhe `/comunidades/*` ao SPA e configure o mesmo cabeçalho de não indexação em `/secretaria` e `/fiel`. Se precisar de sitemap dinâmico e prévias antes de o JavaScript executar, encaminhe as páginas de comunidades e o sitemap ao Express, com a origem canônica configurada.

## Recorrência de eventos

Os horários habituais já podem ser cadastrados por frequência. A geração automática de ocorrências fica pendente de aprovação de uma proposta separada. Uma série exigiria frequência com limite, início e fim no horário de Brasília, chave única de série e data, prévia de geração e registro de exceções. A edição de uma ocorrência, desta e das próximas ou da série completa precisa preservar ocorrências passadas e cancelamentos. A gravação e a prévia teriam limites explícitos, com testes de duplicação, concorrência e transições de mês. O cadastro atual permite confirmar cada ocorrência pela agenda.

## Arquivos e dependências

- Banco em `backend/prisma/schema.prisma` e na migração versionada.
- Backend em `backend/src/routes/{communities,agenda,site}.js`, `backend/src/services/communities.js`, `backend/server.js` e `backend/.env.example`.
- Site em `frontend/src/App.jsx`, `frontend/src/public.css`, `frontend/src/components/{Communities,MonthlyAgenda}.jsx`, `frontend/src/components/{communities,agenda-refinement}.css`, `frontend/src/lib/communities.js` e `frontend/vite.config.js`.
- Painel em `frontend/src/components/admin/{CommunityManager,CommunityEditor,Dashboard,AgendaManager,AdminOverview}.jsx`, `frontend/src/components/admin/{community-admin,admin-agenda}.css` e `frontend/src/components/admin/adminLabels.js`.
- Testes em `backend/test/{communities,integration}.test.js`, `backend/package.json`, `scripts/e2e-api.mjs` e `e2e/{communities,staff,admin-refinement}.spec.ts`.
- A implementação reutiliza as dependências existentes.

## Evidências da validação

O Chromium verificou a listagem, o detalhe público e o formulário administrativo em 360, 390, 768, 1024, 1366 e 1920 px. Uma medição complementar cobriu 18 combinações de largura e página para diretório, detalhe e agenda. A cópia do endereço foi confirmada na área de transferência. Os testes automatizados de acessibilidade cobriram o editor e a página individual. A avaliação formal com leitores de tela e outros navegadores está pendente. [Medição complementar da interface pública](.local/comunidades/verificacao-publica.json)

O fluxo de navegação confirmou a ausência de acesso administrativo no cabeçalho, no rodapé e no menu móvel, a entrada na Área do fiel e o logout da equipe. O acesso direto à Secretaria funcionou para os perfis autorizados. A suíte confirmou as respostas 401 e 403 conforme a sessão e o perfil, bem como a ausência de comunidades ocultas no sitemap. O mapa e os arquivos de imagem dos testes usaram respostas controladas no navegador. Os registros fictícios das capturas correspondem à base exclusiva de testes.

A rodada final aprovou **58 de 58 testes**, com 13 unitários, 11 de integração e 34 end-to-end sobre o build de produção. O Playwright registrou zero falhas, testes ignorados ou instabilidades. Lint, checagem de tipos e build também passaram. [Testes](.local/comunidades/testes-finais.log) · [Playwright](.local/comunidades/validacao/playwright-report/index.html) · [Lint](.local/comunidades/lint-final.log) · [Tipagem](.local/comunidades/typecheck-final.log) · [Build](.local/comunidades/build-final.log)

| Tela | Captura |
| --- | --- |
| Diretório público | [Celular, 390 px](.local/comunidades/diretorio-390.png) · [Desktop, 1440 px](.local/comunidades/validacao/depois/comunidades-lista-1440.png) |
| Detalhe da comunidade | [Celular, 390 px](.local/comunidades/detalhe-390.png) · [Desktop, 1440 px](.local/comunidades/validacao/depois/comunidade-detalhe-1440.png) |
| Gestão de comunidades | [Lista, 1440 px](.local/comunidades/validacao/depois/comunidades-administracao-1440.png) · [Editor, 390 px](.local/comunidades/validacao/depois/comunidades-editor-390.png) |
| Agenda administrativa | [Evento filtrado por comunidade](.local/comunidades/validacao/depois/comunidade-agenda-administrativa.png) |
