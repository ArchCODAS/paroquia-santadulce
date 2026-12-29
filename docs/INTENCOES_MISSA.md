# Intenções de Missa

## Implementação

O módulo foi integrado ao banco relacional, à agenda, ao portal do fiel e ao painel da secretaria. Cada solicitação possui protocolo único, categoria, celebração, comunidade da celebração, status, observações e trilha de alterações.

### Banco e migrations

- `MassIntentStatus`: PENDING, UNDER_REVIEW, CONFIRMED, CELEBRATED, REFUSED e CANCELLED.
- `IntentCategory`: categorias gerenciáveis, com seed das oito categorias iniciais.
- `MassIntent`: vínculo com fiel, categoria, evento e comunidade, com índices para consultas administrativas.
- `MassIntentHistory`: histórico de status e justificativas.
- `Notification`: notificações internas vinculadas ao fiel e à intenção.
- `AgendaEvent`: regras `acceptsIntentions`, `intentionsDeadline`, `intentionLimit` e `intentionsAutoConfirm`.

Migration: `backend/prisma/migrations/20261205120000_mass_intentions/migration.sql`.

## Rotas

Portal do fiel:

- `GET /api/member/mass-intentions/options`
- `GET /api/member/mass-intentions`
- `POST /api/member/mass-intentions`
- `PATCH /api/member/mass-intentions/:id/cancel`
- `GET /api/member/notifications`

Secretaria/admin:

- `GET /api/admin/mass-intentions/options`
- `GET /api/admin/mass-intentions`
- `POST /api/admin/mass-intentions` (cadastro presencial)
- `GET /api/admin/mass-intentions/:id`
- `PATCH /api/admin/mass-intentions/:id`
- `POST/PATCH /api/admin/mass-intentions/categories`

## Regras de segurança

- O fiel só consulta e cancela solicitações próprias.
- Rotas administrativas exigem `ADMIN` ou `SECRETARY` no backend.
- Celebrações indisponíveis, canceladas, encerradas, privadas ou acima do limite são rejeitadas.
- Transições de status são controladas; registros celebrados, recusados ou cancelados não retornam a estados ativos.
- Mudança administrativa de celebração exige justificativa.
- Não há vínculo obrigatório com contribuição financeira.

## Interface

O portal ganhou o painel “Intenções de Missa”, com criação, seleção de comunidade/celebração, acompanhamento de protocolo, status, observações e cancelamento pendente. A secretaria ganhou listagem com busca/filtros, drawer de gestão, categorias, cadastro presencial e impressão agrupada por celebração e categoria (a caixa de impressão do navegador permite salvar em PDF).

## Validação executada

- `npm run db:generate --prefix backend` — aprovado.
- Migration e seed aplicados em `paroquia_test` e `paroquia_e2e_test` isolados — aprovados.
- Testes unitários backend: **30 aprovados**.
- Testes de integração backend: **15 aprovados**, incluindo fluxo de intenções, isolamento entre fiéis, confirmação e histórico.
- E2E navegador visitante: **3 aprovados**.
- `npm run lint` — aprovado.
- `npm run typecheck` — aprovado.
- `npm run build` — aprovado.

O envio de e-mail/SMS não foi inventado: o módulo usa notificações internas já persistidas. A integração com canais externos pode ser adicionada quando houver um provedor configurado no ambiente.
