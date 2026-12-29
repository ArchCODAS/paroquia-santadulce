# 06 — Banco de dados e integridade

Referência principal: [schema.prisma](../../backend/prisma/schema.prisma). Driver Prisma `mysql`, compatível com o ambiente MariaDB documentado no projeto. Não foi consultado conteúdo pessoal nem executada migration nesta análise.

## Três níveis

**Pároco:** “O banco é o arquivo organizado da paróquia: guarda cadastros, programação, publicações e registros de contribuição. Desligar o site não apaga esse arquivo; perder o disco sem backup é outra situação.”

**Para você:** cada tabela representa um tipo de informação. O `id` identifica um registro; uma chave estrangeira aponta para outro. Um evento guarda `communityId` em vez de copiar o endereço inteiro da comunidade. A API consulta a relação quando monta a resposta.

**Desenvolvedor:** “O modelo é relacional, com UUIDs, constraints únicas, índices compostos, foreign keys e ações explícitas de exclusão. Prisma usa `DATABASE_URL`; migrations SQL versionadas adicionam inclusive CHECKs não expressos integralmente no schema Prisma. Valores financeiros usam DECIMAL(10,2).”

## Tabelas reais

| Modelo | Finalidade e particularidades |
|---|---|
| User | Conta, hash da senha, role, verificações de contato, códigos com hash, `sessionVersion` |
| Member | Cadastro paroquial; vínculo opcional e único com User; CPF, endereço e contatos opcionais/conforme campo |
| Donation | Valor decimal, referência única, idempotencyKey única opcional, tipo, status, vínculo ao membro e responsável pela conferência |
| AuthThrottle | Contadores/bloqueios de falhas; identificadores em HMAC, não e-mail em texto puro |
| AuditLog | Ação, entidade, ator, IP, metadata e data; não é uma versão completa de todo registro |
| AgendaEvent | Data/hora, título, celebrante, tipo, publicação/cancelamento, comunidade ou local externo |
| Community | Identidade, slug único, matriz, status, endereço, contatos, coordenadas e textos |
| CommunityImage | URL e texto alternativo, ordenação única dentro da comunidade; não armazena arquivo |
| CommunityMassSchedule | Dia, horário, frequência, validade e status do horário habitual; não é ocorrência confirmada |
| PublicationCategory | Categoria com slug único e arquivamento |
| Publication | Conteúdo e galeria em JSON, ciclo editorial, SEO, datas e relações opcionais |
| PublicationMedia | Arquivo otimizado em `MEDIUMBLOB`, autoria do upload e data |
| PublicationMediaLink | Relação N:N entre publicação e mídia; chave primária composta |

Há 13 modelos de aplicação. Não há tabela de intenções, recorrências de eventos, notificações, sessão individual ou cache litúrgico no schema. `sessionVersion` em User não equivale a uma tabela de sessões.

## Diagrama das relações reais

```mermaid
erDiagram
  User o|--o| Member : vincula
  Member o|--o{ Donation : identifica
  User o|--o{ Donation : confirma
  User o|--o{ AuditLog : realiza
  Community o|--o{ AgendaEvent : recebe
  Community ||--o{ CommunityImage : possui
  Community ||--o{ CommunityMassSchedule : informa
  PublicationCategory o|--o{ Publication : classifica
  Community o|--o{ Publication : relaciona
  AgendaEvent o|--o{ Publication : relaciona
  User o|--o{ Publication : cria_e_edita
  User o|--o{ PublicationMedia : envia
  Publication ||--o{ PublicationMediaLink : utiliza
  PublicationMedia ||--o{ PublicationMediaLink : vincula
  AuthThrottle {
    string key PK
    int failures
    datetime lockUntil
  }
```

User tem duas relações distintas com Publication: criador e último editor; estão agrupadas no diagrama por legibilidade. Não desenhamos uma relação missa–intenção porque ela não existe.

## Integridade: exemplos para explicar

- **E-mail e CPF:** índices únicos impedem duplicação dos valores não nulos; normalizar e-mail no backend evita diferenças triviais.
- **Matriz:** `matrixKey` único combinado com CHECK `Community_single_matrix_key` permite apenas um registro MATRIX com chave 1. Não é uma tabela separada.
- **Dinheiro:** CHECK `Donation_amount_positive` rejeita valores não positivos. Backend valida centavos antes de gravar. Decimal protege a persistência; conversões em JSON para Number não tornam todo cálculo arbitrário de ponto flutuante seguro.
- **Histórico:** `AgendaEvent.communityId` usa RESTRICT; excluir uma comunidade com eventos não os apaga. A interface privilegia arquivar. Donor/autor pode usar SET NULL para preservar registros.
- **Imagens e horários:** filhos da comunidade têm CASCADE caso a linha seja apagada diretamente. Isso não significa que exista uma operação pública de exclusão de comunidade.
- **Publicações:** categoria usa RESTRICT; evento/comunidade/autores usam SET NULL; apagar publicação remove links de mídia, não automaticamente o arquivo compartilhado.

## Migrations versionadas

[Diretório de migrations](../../backend/prisma/migrations) contém 12 etapas:

1. `20260809180000_initial_schema`: estrutura inicial.
2. `20260810000000_agenda_events`: agenda.
3. `20260810110000_member_preferences`: preferências.
4. `20260810140000_security_and_user_member_relation`: segurança e vínculo conta/cadastro.
5. `20260811090000_profile_and_verification_channel`: perfil e canal de verificação.
6. `20260811120000_audit_and_tithe`: auditoria e dízimo.
7. `20261025110000_donation_reconciliation`: conciliação.
8. `20261130100000_staff_agenda_and_query_indexes`: equipe e índices.
9. `20261130110000_require_positive_donations`: CHECK de valor positivo.
10. `20261130120000_invalidate_unverified_email_reset_codes`: invalida códigos de recuperação ligados a e-mails não verificados.
11. `20261201160000_parish_communities`: comunidades, horários, relações e constraints.
12. `20261204090000_parish_publications`: CMS e mídias.

O nome explica a intenção; o SQL é a autoridade para a transformação exata. A migration de valores positivos pode falhar diante de dados históricos inválidos: isso exige conciliação, não apagar registros. A de comunidades mantém local antigo nulo, sem inventar vínculo com a matriz.

## Índices e transações

Há índices por `published/startsAt`, comunidade/tipo/data, status/tipo/data de contribuição, membro/data, status/publicação/expiração e categoria/comunidade nas publicações. Eles favorecem as consultas correspondentes, sem prometer que qualquer pesquisa `contains` será rápida.

Cadastro de conta e membro é transacional. Publicação, vínculos e auditoria também. A conciliação usa atualização atômica condicionada ao estado pendente. Listagens financeiras e editoriais usam `RepeatableRead` para lista/contagem consistentes. Isso reduz inconsistências; não dispensa testes sob carga e análise de deadlocks.

## Persistência, exportação e backup

A persistência é externa ao processo Node. Reiniciar a aplicação não deveria apagar registros, mas esse capítulo não executou teste de reinicialização. [backup.js](../../backend/scripts/backup.js) existe e executa mysqldump com `--single-transaction`, salva primeiro `.partial` e só renomeia no sucesso. Existir script não comprova backup agendado, cópia externa nem restauração testada. Consultar [OPERATIONS.md](../../backend/OPERATIONS.md).

`GET /api/me/export` exporta dados do titular em JSON; não é exportação administrativa completa. Um dump pode migrar os dados para infraestrutura compatível. Mudar para PostgreSQL exigiria adaptar provider, SQL específico, constraints e testar migrations.

**Resposta pronta:** “Temos estrutura e procedimento de backup; antes de produção precisamos comprovar frequência, armazenamento protegido e restauração. Não vou afirmar que existe cópia atual sem verificar.”

## Testes identificados e limite desta análise

[database.test.js](../../backend/test/database.test.js) cobre dinheiro, unicidade e preservação do histórico; [integration.test.js](../../backend/test/integration.test.js) cobre matriz única e concorrência. Seus cenários exigem banco local `_test` e variáveis de habilitação. Foram lidos, não executados por este capítulo. Migrations aplicadas no ambiente precisam ser verificadas pelo procedimento operacional, sem reset do banco de demonstração.
