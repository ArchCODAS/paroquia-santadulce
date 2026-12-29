# 11 — Privacidade e decisões institucionais

Este capítulo descreve tratamento técnico observado no código em 04/12/2026. Não é parecer jurídico nem declaração de conformidade com a LGPD. As decisões sobre base legal, responsabilidades, prazos e direitos devem ser validadas pela paróquia com orientação adequada.

## Três níveis de explicação

**Pároco:** “Precisamos cuidar dos cadastros e da confiança dos fiéis. O sistema separa o acesso público do acesso da secretaria e oferece recursos para consultar, corrigir e remover a própria conta, preservando registros financeiros de forma reduzida.”

**Para você:** proteger senha não resolve toda privacidade. Nome, telefone, endereço, histórico financeiro, imagens e relação com uma instituição religiosa podem revelar aspectos delicados da pessoa. É necessário limitar quem acessa, por qual motivo e por quanto tempo.

**Desenvolvedor:** “Há projeções explícitas em Prisma, autorização por papel, filtro de titular em Member.userId, exportação própria e fluxo transacional de exclusão/anonimização. AuditLog conserva dados operacionais. Não há política técnica central de retenção nem prova de conformidade jurídica completa.”

## Inventário de dados observados

| Dados | Local | Finalidade técnica | Quem acessa pelo sistema |
|---|---|---|---|
| Nome, e-mail, senha com hash, perfil, contatos verificados, preferências | User | Conta e autenticação | Titular vê campos selecionados; equipe/ADMIN conforme rota, nunca hash na resposta pública |
| Telefone, nome/e-mail, CPF e endereço no modelo | Member | Cadastro e vínculo a contribuições | Titular/exportação; secretaria consulta projeção com nome, e-mail, telefone, data e contagem de contribuições |
| Valor, tipo, datas, situação e identificação do doador | Donation | Registro/conferência e histórico | Titular vinculado ou equipe autorizada |
| IP, ator, ação, entidade e metadata | AuditLog | Rastreabilidade de operações selecionadas | ADMIN em listagem geral; titular em recorte de ações sobre sua conta |
| Chaves HMAC e contadores de tentativas | AuthThrottle | Defesa contra abuso | Backend; não expostos ao portal |
| Imagens, autor institucional e textos | Publication/Media e CommunityImage | Divulgação institucional | Público somente quando conteúdo elegível; staff acessa rascunho |
| Contatos e localização de comunidades | Community | Comunicação pública institucional | Público quando comunidade ativa/publicada |

CPF/endereço existirem no schema não significa que sejam exigidos no cadastro público atual, que recebe nome, e-mail, telefone, senha e canal. Evite dizer que todos os dados são obrigatórios.

## Direitos e ferramentas realmente implementadas

Fonte principal: [profile.js](../../backend/src/routes/profile.js).

- `GET /api/me/export`: JSON com conta sem hashes, perfil, contribuições e recorte da auditoria. Só do usuário autenticado.
- `PATCH /api/me`: permite atualizar nome, telefone quando não protegido pela verificação e preferência de comunicados. Trocar e-mail ou telefone confirmado é bloqueado com orientação de contato à secretaria; não há aqui fluxo completo de reverificação para troca.
- `DELETE /api/me`: MEMBER precisa informar a senha. Remove User. Sem contribuições, apaga Member; havendo histórico, anonimiza nome/e-mail/telefone/endereço/CPF do cadastro e limpa donorName/donorEmail/donorPhone das contribuições vinculadas.
- Os valores, datas e status financeiros permanecem. IP e metadata da auditoria não são automaticamente eliminados nesse fluxo. Logo, não prometa apagamento absoluto ou anonimização irreversível de toda informação relacionada.
- Doações públicas não vinculadas a Member não são encontradas automaticamente só pelo e-mail na exclusão da conta; isso é importante para uma solicitação institucional de eliminação abrangente.
- Preferência `receberComunicados` existe; não comprova uma plataforma completa de disparo/consentimento versionado.

**Resposta oral:** “A pessoa pode exportar informações e excluir sua conta. Há retenção do histórico financeiro com redução de identificação, e a secretaria precisa avaliar solicitações mais amplas conforme as obrigações institucionais.”

## Divulgação pública e terceiros

CMS aceita confirmação `mediaAuthorized` e upload exige autorização declarada. Isso é uma barreira de fluxo, não um arquivo de termos de autorização assinados. A paróquia deve definir quem verifica consentimentos, especialmente em fotografias de crianças e adolescentes.

SMTP/SMS transmitem contatos e mensagens ao provedor configurado. Mapas/imagens externas podem revelar IP e informações de navegação ao serviço quando carregados. Liturgia consultada pelo backend reduz contato direto do navegador com o fornecedor dos textos, mas links externos e compartilhamento levam o visitante a terceiros. Não dizer “nenhum dado vai para terceiros”. Consulte também o capítulo de integrações.

## Lacunas e decisões pendentes

1. Formalizar responsável institucional pelo tratamento, canais de atendimento e responsáveis técnicos; não presumir que o desenvolvedor seja automaticamente o controlador.
2. Validar finalidades, bases legais, comunicações e tratamento de informações ligadas à participação religiosa.
3. Definir retenção de cadastros, contribuições, auditoria, uploads e backups; não foi identificada limpeza geral agendada.
4. Definir concessão/revogação de acessos da secretaria, revisão periódica e orientação para não compartilhar contas.
5. Registrar autorização de fotografias e contatos que serão divulgados; confirmar que textos de política correspondem à prática.
6. Estabelecer procedimento de incidentes, proteção/cópia externa dos backups e teste de restauração.
7. Avaliar contratos e condições de hospedagem, e-mail, SMS e demais operadores; não documentar credenciais.
8. Rever minimização: CPF/endereço só quando necessários a finalidade confirmada; evitar incluir dados privados em texto livre de notícias, eventos e motivo de cancelamento.
9. Implementar atendimento de exclusão/retificação que alcance registros legados, doações públicas e backups conforme política aprovada, sem apagar histórico indevidamente.

## Respostas para perguntas sensíveis

**“Está adequado à LGPD?”** “Existem medidas técnicas de controle de acesso, exportação e exclusão. A conformidade completa exige também decisões e procedimentos jurídicos e institucionais que precisamos validar.”

**“Quem vê os dados dos fiéis?”** “O próprio fiel vê seus dados. A equipe autorizada vê informações necessárias às funções administrativas; administradores têm poderes adicionais. Visitantes não recebem cadastros privados pelas rotas públicas.”

**“Posso pedir exclusão?”** “Há remoção da conta e redução de dados pessoais vinculados, mas certos registros podem precisar ser conservados. O alcance e prazo de uma solicitação devem ser tratados pela paróquia, não prometidos sem análise.”

**“Por que existe IP na auditoria?”** “Para ajudar na rastreabilidade. Precisamos definir acesso, retenção e proteção, porque não é um dado que deve circular livremente.”

**“Quem é responsável?”** “Precisamos formalizar a responsabilidade institucional da paróquia e os prestadores envolvidos, em vez de pressupor uma resposta apenas pelo código.”

## Evidências e limites

[Schema](../../backend/prisma/schema.prisma), [perfil](../../backend/src/routes/profile.js), [projeções administrativas](../../backend/src/routes/admin.js), [auditoria](../../backend/src/services/audit.js), [publicações](../../backend/src/routes/publications.js). Análise de código não comprova processo institucional, treinamento, contrato, autorização de imagem ou atendimento efetivo de solicitações. Nenhum dado pessoal real foi necessário para este capítulo.
