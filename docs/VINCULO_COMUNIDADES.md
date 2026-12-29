# Vínculo estrutural dos fiéis às comunidades

## Estrutura de dados

- `Member.communityId` mantém o vínculo atual, opcional para registros legados ou fiéis que ainda não identificaram uma comunidade.
- `CommunityTransferRequest` registra solicitações do fiel, decisão, justificativa e responsável.
- `CommunityMembershipHistory` registra cada mudança sem apagar a sequência anterior.
- `Donation.originCommunityId` e `Donation.destinationCommunityId` são snapshots da operação; a origem nunca é recalculada a partir do vínculo atual.
- `MassIntent.requesterCommunityId` registra a comunidade de origem no momento da solicitação; `celebrationCommunityId` continua sendo a comunidade de destino da celebração.

Migration: `backend/prisma/migrations/20261206100000_community_membership/migration.sql`.

## Fluxos implementados

- Cadastro público consulta comunidades ativas e publicadas em `/api/communities/registration-options`.
- O cadastro permite “Ainda não pertenço / não sei informar”, preservando compatibilidade com registros legados.
- O fiel consulta seu vínculo em `GET /api/member/community` e solicita alteração em `POST /api/member/community-transfer`.
- Secretaria/admin analisam solicitações em `GET/PATCH /api/admin/community-transfers`.
- Alterações administrativas autorizadas podem ser feitas por `PATCH /api/admin/members/:id/community`.
- O painel de membros filtra por comunidade e o painel de contribuições filtra por comunidade de origem.
- A secretaria pode consultar indicadores por comunidade em `GET /api/admin/community-summary/:id`.

## Preservação e segurança

O backend determina a comunidade atual a partir do `Member` autenticado. O frontend não consegue escolher a origem de uma contribuição ou intenção autenticada. A comunidade da operação é gravada no momento da criação e não muda quando o fiel é transferido posteriormente.

Comunidades inativas ou não publicadas não aparecem em novos cadastros e não podem ser destino de novas transferências. Nenhuma lista de fiéis é exposta em rotas públicas.

## Validação

- Migration aplicada em bancos isolados de teste.
- Teste de integração de vínculo, aprovação, histórico e snapshot financeiro aprovado.
- Suíte de integração completa: 16 testes aprovados.
- Suíte unitária: 30 testes aprovados.
- E2E do portal do fiel: 4 testes aprovados.
- Lint, typecheck e build aprovados.

O modelo `Member` anterior não possuía comunidade de origem; por isso, registros existentes permanecem com `communityId = NULL` até serem informados pelo fiel ou pela secretaria. Isso evita atribuir uma comunidade sem evidência histórica.
