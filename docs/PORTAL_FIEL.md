# Portal do Fiel

O Portal do Fiel agora utiliza uma navegação persistente, com visão geral, contribuições, Intenções de Missa, Minhas solicitações, perfil e segurança da conta.

## Central de solicitações

`GET /api/member/requests` agrega, sem duplicar registros, os pedidos de alteração de comunidade e as intenções do fiel autenticado. Os filtros `type`, `status`, `from`, `to`, `page` e `limit` são opcionais. `GET /api/member/requests/:type/:id` retorna os detalhes e o histórico apenas do próprio usuário.

Tipos normalizados:

- `COMMUNITY_TRANSFER`: solicitação de vínculo ou alteração de comunidade;
- `MASS_INTENT`: intenção de Missa.

O protocolo das transferências comunitárias é um identificador estável derivado do UUID legado (`COM-...`), preservando compatibilidade sem migration destrutiva. As intenções usam o protocolo persistido no modelo `MassIntent`.

## Segurança

Todas as rotas da central exigem token válido e papel `MEMBER`. O backend filtra por `requesterId` e nunca retorna `secretaryNotes` nas respostas do fiel. O cancelamento de pedidos comunitários e de intenções só é permitido no estado pendente e é protegido por atualização condicional.

`GET /api/member/overview` reúne perfil, comunidade atual, próximas celebrações publicadas, contribuições recentes, intenções confirmadas, solicitações ativas e notificações. As consultas usam os dados persistidos existentes.

## Desenvolvimento

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

O teste de integração `backend/test/member-requests-http.test.js` cobre agregação, isolamento entre usuários, detalhes e cancelamento de solicitações.
