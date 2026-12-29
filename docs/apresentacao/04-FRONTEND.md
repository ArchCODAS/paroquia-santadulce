# 04 — Como a interface funciona

Análise estática da versão local em 4/12/2026. Este capítulo descreve código inspecionado; não representa uma nova certificação de acessibilidade ou execução de todas as jornadas.

## Três formas de explicar

**Ao pároco:** “O portal reúne informações públicas e duas áreas de trabalho: a do fiel e a da secretaria. A equipe cadastra uma informação uma vez, e o portal a apresenta nos locais relacionados.”

**Para você:** o navegador recebe HTML, CSS e JavaScript. O React monta componentes e mantém estados, como a data selecionada ou o formulário aberto. Quando precisa de dados, chama a API; o backend consulta o banco e devolve JSON. Alterar a tela não altera o banco até uma operação de gravação ser aceita.

**Ao desenvolvedor:** “É uma SPA React, construída com Vite, com roteamento próprio em `App.jsx` baseado em `window.location`, `pushState` e `popstate`. Há carregamento sob demanda com `lazy`/`Suspense`. A aplicação não utiliza React Router nem SSR completo do conteúdo.”

Evidências: [App.jsx](../../frontend/src/App.jsx), [main.jsx](../../frontend/src/main.jsx), [api.js](../../frontend/src/lib/api.js), [vite.config.js](../../frontend/vite.config.js).

## Mapa público real

| URL | Implementação | Origem do conteúdo |
|---|---|---|
| `/` | `App.jsx`, `MonthlyAgenda`, `TitheForm`, `LiturgyPreview`, `PublicationTeasers` | Mistura de textos institucionais no código e consultas à API |
| `/comunidades` e `/comunidades/:slug` | `Communities.jsx` | Comunidades, imagens, horários e eventos do banco |
| `/agenda` | `MonthlyAgenda.jsx` | Eventos publicados da API por mês |
| `/liturgia-diaria?data=AAAA-MM-DD` | `Liturgy.jsx`, `LiturgyCalendar.jsx` | API interna intermediando o provedor Dancrf |
| `/noticias` e `/noticias/:slug` | `Publications.jsx` | Publicações elegíveis, categorias e associações do banco |
| `/fiel` | `PortalAuth.jsx`, `member/MemberPortal.jsx` | Autenticação e dados do próprio titular |
| `/secretaria` | `PortalAuth.jsx`, `admin/Dashboard.jsx` | Recursos administrativos autorizados |
| `/secretaria/publicacoes`, `/nova`, `/:id/editar` sob essa base | `PublicationManager.jsx`, `PublicationEditor.jsx` | CMS protegido |
| `/privacidade`, `/termos-de-uso`, `/contribuicoes-e-reembolsos`, `/cookies` | `LegalPages.jsx` | Textos estáticos, sujeitos à revisão institucional |
| Caminho desconhecido | `App.jsx`, e servidor de produção | Tela de página não encontrada; HTTP 404 quando servido pela rota de produção |

“A paróquia” e “Dízimo e doações” são acessos a seções da homepage, não módulos de edição institucional genérica. Parte da identidade, contatos e textos está em [institutional-info.js](../../frontend/src/lib/institutional-info.js), [InstitutionalDetails.jsx](../../frontend/src/components/InstitutionalDetails.jsx) e no próprio `App.jsx`. Não diga que toda frase do site pode ser alterada pela secretaria.

## Fluxo de uma consulta

```mermaid
sequenceDiagram
    actor Fiel
    participant Tela as MonthlyAgenda
    participant Cliente as apiRequest
    participant API as GET /api/agenda
    participant Banco as Prisma / banco
    Fiel->>Tela: Escolhe mês e comunidade
    Tela->>Cliente: Consulta parâmetros
    Cliente->>API: HTTP GET
    API->>Banco: Busca eventos públicos elegíveis
    Banco-->>API: Registros
    API-->>Cliente: JSON
    Cliente-->>Tela: Dados ou erro
    Tela-->>Fiel: Programação / estado vazio / mensagem
```

`apiRequest` usa `/api` por padrão ou `VITE_API_URL`, solicita JSON, limita a espera a 15 segundos e combina timeout com cancelamento do componente. Um `401` autenticado emite `paroquia:session-expired`. Essa é organização da experiência; a autorização real está no servidor.

## Organização e reutilização

Há componentes próprios, não uma implantação de Shadcn ou outro pacote de interface: `ui/Modal.jsx`, `ConfirmDialog.jsx`, `Icon.jsx`, `ParishMark.jsx`; no administrativo, `AdminShell`, `AdminTable` e `AdminListControls`. Tokens e padrões aparecem em `design-system.css`; as áreas também possuem folhas específicas, como `public.css`, `liturgy.css` e `publication-editor.css`.

**Fala simples:** “Botões e formulários seguem padrões comuns, para a secretaria não precisar reaprender cada página.”

**Fala técnica:** “A composição utiliza componentes funcionais, hooks, estilos CSS e componentes compartilhados; há estados locais por módulo, sem uma store global Redux.”

A sidebar possui versões expandida/compacta e navegação mobile em `AdminShell.jsx`. O menu público mantém Área do fiel e não oferece Secretaria. A URL administrativa permanece funcional: ausência do link é uma escolha de navegação, não uma barreira de segurança.

## Atualização: o que significa ‘automática’

Depois de salvar, os componentes administrativos refazem consultas ou atualizam seu estado. O visitante recebe a versão nova na próxima consulta/navegação/recarregamento. Não foi identificado WebSocket ou transmissão em tempo real para todas as abas abertas. Agendamento e expiração de publicações são calculados pelo backend ao consultar as datas. Liturgia tem tratamento específico de virada do dia.

Resposta oral: “O portal usa o mesmo banco da secretaria, sem copiar dados manualmente entre páginas. Uma página já aberta pode precisar ser atualizada para buscar a alteração.”

## Responsividade, leitura e falhas

O CSS usa media queries, grids e flexbox; o calendário litúrgico fica expansível em telas menores. Existem labels, estados `role="alert"`/`status`, links para pular ao conteúdo, foco de títulos e confirmações. Fotografias usam texto alternativo, carregamento lazy em vários contextos e tratamento de imagem indisponível. Liturgia permite quatro níveis de fonte persistidos localmente.

Isso demonstra intenção e mecanismos de acessibilidade, não comprova conformidade integral WCAG. A demonstração deve testar teclado, zoom, menus e largura de celular. Compatibilidade com leitores de tela e todos os navegadores requer validação própria.

`PortalBoundary` captura falhas de renderização nos portais; `Suspense` oferece carregamento. Os módulos possuem estados vazios, erros e tentativas novamente. Não há promessa de funcionamento offline: mensagens e cache de liturgia em memória não equivalem a uma aplicação offline.

## SEO: preciso ao explicar

[site.js](../../backend/src/routes/site.js) serve o build de produção e injeta títulos, descrição, canonical, Open Graph e JSON-LD para comunidades/notícias. Gera sitemap apenas com entidades públicas e marca secretaria/fiel e páginas inexistentes como não indexáveis. Datas individuais de liturgia usam `noindex, follow`; o canonical é a página base.

Essa camada só é montada quando `PUBLIC_SITE_ORIGIN` está configurado e precisa do build em `frontend/dist`. O servidor Vite de desenvolvimento não prova que esses recursos estão publicados. O corpo principal continua sendo renderizado no cliente: metadados dinâmicos não são SSR integral.

**Ao pároco:** “O projeto prepara as páginas para busca e compartilhamento, mas aparecer no Google depende também da publicação do domínio e da indexação.”

**Para você:** o título no navegador pode mudar via React; robôs de compartilhamento podem depender do HTML inicial. Por isso há metadados também no servidor.

**Ao desenvolvedor:** “Temos metadados server-side e sitemap condicionado à elegibilidade pública, com corpo CSR; ainda é preciso validar o deploy e o comportamento dos rastreadores.”

## Perguntas prováveis

- **A secretaria precisa programar para publicar notícia?** Não: usa o editor administrativo. Configuração global e alterações de layout continuam exigindo desenvolvimento.
- **Funciona no celular?** Há implementação responsiva; mostre as páginas efetivamente verificadas, sem prometer todos os dispositivos.
- **Atualiza sem instalar aplicativo?** Sim, é uma aplicação web acessada pelo navegador.
- **Tudo aparece instantaneamente em todas as telas?** Não há sincronização push geral; dados são atualizados nas consultas.
- **Por que o link da secretaria sumiu?** Para separar navegação pública e operação interna. JWT e verificação de perfil no backend são os controles de acesso.

## Evidências e testes associados

Consulte `e2e/visitor.spec.ts`, `e2e/member.spec.ts`, `e2e/communities.spec.ts`, `e2e/liturgy.spec.ts`, `e2e/publications.spec.ts`, `e2e/publications-public.spec.ts`, `e2e/cms-editor.spec.ts`. A existência desses arquivos indica cenários automatizados disponíveis, não aprovação nesta análise. Resultados de execução devem ser lidos no relatório consolidado desta preparação.
