# 05 — Backend: onde as regras são aplicadas

Análise estática de 04/12/2026. Os testes citados são evidências de cobertura escrita, não resultados novos de execução deste capítulo. Nenhum código de aplicação foi alterado para elaborar o material.

## Três maneiras de explicar

**Ao pároco:** “A secretaria cadastra uma informação uma vez. O servidor verifica quem pode alterá-la, guarda os dados e entrega aos visitantes somente o que foi publicado.”

**Para você:** o React roda no navegador. Quando precisa de dados, usa HTTP e JSON para conversar com o Express. O servidor aplica validações, consulta o Prisma e responde. Esconder um botão não impede uma requisição manual: por isso as permissões precisam estar no servidor.

**A um desenvolvedor:** “É uma API Express com módulos ES, roteadores por domínio e Prisma Client compartilhado. As regras estão distribuídas entre handlers e serviços; não existe uma camada universal de controllers/repositories. JWT é validado contra o estado atual do usuário no banco. As operações críticas usam transações e algumas usam controle de revisão.” Isso descreve a organização observada, sem atribuir ao projeto uma arquitetura hexagonal que ele não tem.

## Entrada e responsabilidades

- [server.js](../../backend/server.js): cria `app`, registra CORS, limites de corpo, cabeçalhos, rotas, healthcheck e tratamento global de erros. Exporta `startServer`, encerra conexões no desligamento.
- [config.js](../../backend/src/config.js): valida configuração mínima e lê origens permitidas, serviços de comunicação e proxies confiáveis. Os valores secretos não pertencem à documentação.
- [db.js](../../backend/src/db.js): instancia `PrismaClient`.
- [middleware/auth.js](../../backend/src/middleware/auth.js): valida token, usuário atual e perfil.
- [utils.js](../../backend/src/utils.js): normalização de texto/e-mail, validação de senha e serialização dos campos autorizados.
- [services](../../backend/src/services): regras de contribuições, comunidades, publicações, integração litúrgica, comunicação, auditoria e revisões.

## Inventário de endpoints

Todos abaixo recebem prefixo `/api`. O fato de existir endpoint não prova que toda operação tenha um botão próprio.

| Arquivo de rotas | Rotas relevantes | Acesso e efeito |
|---|---|---|
| [auth.js](../../backend/src/routes/auth.js) | POST `/register`, `/verify-account`, `/resend-verification`, `/login`, `/request-password-reset`, `/reset-password`, `/logout` | Cadastro cria MEMBER; logout exige sessão. Confirmação e recuperação dependem de entrega configurada |
| [profile.js](../../backend/src/routes/profile.js) | GET/PATCH `/me`; GET `/me/export`; POST `/me/change-password`; DELETE `/me` | Perfil próprio. Exclusão somente MEMBER e com senha |
| profile.js | GET `/member/donations`, `/member/tithe-status` | MEMBER; relaciona `Member.userId` ao usuário autenticado |
| [admin.js](../../backend/src/routes/admin.js) | GET `/admin/dashboard`, `/admin/donations`, `/admin/members`; PATCH `/admin/donations/:id/status` | ADMIN ou SECRETARY |
| admin.js | GET/POST `/admin/users`, DELETE `/admin/users/:id`, GET `/admin/audit-logs` | ADMIN; funcionários não administram outros acessos |
| [agenda.js](../../backend/src/routes/agenda.js) | GET `/agenda`; GET/POST `/admin/agenda`; PATCH/DELETE `/admin/agenda/:id` | Leitura publicada pública; manutenção ADMIN/SECRETARY |
| [communities.js](../../backend/src/routes/communities.js) | GET `/communities`, `/communities/:slug`; GET/POST `/admin/communities`; GET/PATCH `/admin/communities/:id`; GET `/admin/communities/options` | Público filtra visibilidade; administração para equipe |
| [publications.js](../../backend/src/routes/publications.js) | GET `/publications`, `/publications/:slug`, `/publication-categories`, `/publication-media/:file` | Conteúdo e mídia públicos somente quando elegíveis |
| publications.js | GET/POST `/admin/publications`; GET/PATCH/DELETE `/admin/publications/:id`; GET `/admin/publications/options`; POST `/admin/publications/media` | Equipe cria/edita/publica; exclusão só ADMIN, confirmada, em rascunho/arquivo |
| publications.js | GET/POST `/admin/publication-categories`; PATCH `/admin/publication-categories/:id` | Equipe gerencia categorias |
| [donations.js](../../backend/src/routes/donations.js) | POST `/donations/pix` | Público ou autenticado; validação e limitação de requisições |
| [liturgy.js](../../backend/src/routes/liturgy.js) | GET `/liturgia/:data` | Público; serviço dedicado valida a data e consulta/cacheia o provedor |
| server.js | GET `/health` | Executa `SELECT 1`; 200 conectado ou 503 indisponível |

## Exemplo completo: publicar uma notícia

```mermaid
sequenceDiagram
  participant U as Secretaria
  participant F as React
  participant A as Express
  participant D as Prisma/MySQL
  U->>F: Salvar publicação
  F->>A: POST ou PATCH /api/admin/publications + Bearer
  A->>D: Consultar usuário/versão da sessão
  A->>A: Validar perfil, conteúdo, datas e relações
  A->>D: Transação: publicação + vínculos de mídia + auditoria
  D-->>A: Registro persistido
  A-->>F: JSON ou erro de validação/conflito
  F-->>U: Feedback
  Note over A,D: Leitura pública filtra status + publishAt + expiresAt
```

A visibilidade agendada é calculada na consulta, sem depender exclusivamente de cron. `EXPIRED` é um estado efetivo calculado, não um valor persistido no enum. Mudanças aparecem na próxima consulta; não há evidência de push/WebSocket para atualizar automaticamente todas as abas abertas.

## Erros, concorrência e limites

`server.js` retorna erros genéricos para falhas internas, 413 para corpo grande e 429 com `Retry-After` para limites. Corpos JSON têm teto de 100 KB; mídia usa parser binário específico com teto próprio. `publicationData` aceita blocos conhecidos em JSON, não HTML arbitrário.

Publicações usam `Serializable`, revisões baseadas em `updatedAt` e resposta 409 para conflitos. Conciliação financeira aplica UPDATE condicionado a `PENDING` dentro de transação. Não diga que toda gravação do sistema tem a mesma estratégia: categorias e outros registros têm características próprias.

Pesquisa administrativa de membros retorna no máximo 100 registros e não fornece um CRUD completo de membros. A agenda administrativa é carregada como lista completa; seu crescimento exige observação de volume. Não existem endpoints de intenções de missa ou de cobrança bancária automática identificados nesta revisão.

## Respostas orais

**“Por que validar duas vezes?”** “A validação no navegador ajuda a pessoa a preencher; a do servidor impede que uma chamada direta burle as regras.”

**“O frontend fala direto com o banco?”** “Não. Ele conversa com a API; só o backend usa as credenciais do banco.”

**“Se o banco cair?”** “A API acusa indisponibilidade no healthcheck. A aplicação precisa apresentar o erro; isso não significa que os dados foram apagados. Recuperação e disponibilidade dependem também da infraestrutura.”
