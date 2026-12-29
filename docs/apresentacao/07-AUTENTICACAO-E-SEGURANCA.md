# 07 — Autenticação, autorização e segurança

Revisão estática de 04/12/2026. Segurança é um conjunto de controles e procedimentos, não uma garantia absoluta. Este capítulo não certifica a aplicação nem executa ataques. Os cenários automatizados citados foram inspecionados, não reexecutados por este capítulo.

## Explicação em três níveis

**Pároco:** “Cada pessoa entra com sua conta. O servidor decide quais informações ela pode consultar ou alterar. As senhas não ficam guardadas de forma legível, e tentativas repetidas de acesso recebem bloqueios.”

**Para você:** autenticação responde “quem é você?”; autorização responde “pode fazer isso?”. A interface pode esconder ações, mas a API também exige token e verifica o perfil. Um fiel nunca se torna administrador apenas enviando `role: ADMIN` no cadastro.

**Desenvolvedor:** “Usamos bcrypt, JWT HS256 com issuer/audience e expiração de 15 minutos, mais consulta ao usuário no banco a cada autenticação. `sessionVersion` invalida tokens antigos. RBAC diferencia MEMBER, SECRETARY e ADMIN. Há seleção explícita de campos, validações, consultas parametrizadas, controles de repetição e transações.”

## Cadastro, login e sessão real

Fontes: [auth.js](../../backend/src/routes/auth.js), [middleware/auth.js](../../backend/src/middleware/auth.js), [App.jsx](../../frontend/src/App.jsx).

1. POST `/api/register` valida nome/e-mail/telefone/canal/senha, fixa `MEMBER`, cria conta/cadastro em transação e envia código de seis dígitos.
2. Código vem de `crypto.randomInt`, tem validade de 15 minutos e é persistido como bcrypt com custo 10. Cadastro precisa confirmar e-mail ou telefone. Vínculo com cadastro histórico exige confirmação por e-mail para evitar apropriação por telefone informado livremente.
3. POST `/api/login` normaliza e-mail, compara bcrypt e exige contato confirmado. Retorna token e campos públicos do usuário; não retorna hash.
4. `createToken` assina `id`, `role`, `version`, com HS256, `expiresIn: 15m`, issuer e audience fixos. JWT assinado não significa conteúdo criptografado.
5. O frontend guarda a sessão em `sessionStorage`, remove armazenamento legado em `localStorage` e envia `Authorization: Bearer`. Não usa cookie de autenticação HttpOnly.
6. O backend verifica assinatura/tempo/issuer/audience e lê usuário atual, perfil e `sessionVersion`. A autorização usa o perfil atual do banco, não apenas o claim de role.
7. Logout incrementa a versão de sessão. **Invalida os tokens de todas as sessões daquela conta**, não apenas a aba atual. Mudança e recuperação de senha fazem o mesmo.
8. Não foi identificado refresh token nem MFA/TOTP. Verificação de contato no cadastro não é autenticação em dois fatores a cada login.

**Ao explicar a expiração:** “Após 15 minutos o token deixa de valer e é necessário entrar novamente. O servidor também pode invalidar a sessão antes disso ao sair ou alterar a senha.” Não prometa renovação silenciosa que não existe.

## Como as senhas são armazenadas

`bcrypt.hash(senha, 12)` gera um hash com salt. O banco tem campo `User.senha`, mas ele guarda o hash, não a senha original. Novas senhas têm ao menos oito caracteres e no máximo 72 bytes, respeitando o limite de bcrypt; o login tolera entradas legadas maiores para permitir migração via troca.

- **Texto puro:** guardaria a própria senha; não é o fluxo implementado.
- **Criptografia reversível:** depende de chave para recuperar o original; não é o mecanismo das senhas.
- **Hash de senha:** permite verificar a tentativa sem recuperar a senha original. Não torna uma senha fraca impossível de descobrir por tentativas.

**Resposta oral:** “Não consigo consultar a senha original pelo sistema. Se a pessoa esquecer, ela precisa passar pelo fluxo de recuperação, e não pedir que eu leia a senha.” Acesso administrativo ao servidor ainda é poderoso e precisa ser restrito.

## Recuperação, alteração e limitações de entrega

POST `/request-password-reset` envia código somente a contato confirmado com SMTP/SMS disponível. Retorna mensagem genérica para reduzir enumeração. `/reset-password` confere prazo/hash, troca senha e invalida sessões; o consumo é condicionado ao hash/versão atuais para evitar uso concorrente. [change-password.js](../../backend/src/services/change-password.js) exige senha atual e também usa atualização condicional.

Sem SMTP nem SMS configurados, recuperação responde 503. Implementação de entrega não comprova contratação, domínio autenticado, reputação do e-mail ou recebimento real. Cadastro administrativo feito por ADMIN marca e-mail confirmado sem enviar desafio: isso corresponde à criação de acesso por responsável autorizado e exige procedimento institucional de entrega e validação de identidade.

## Matriz efetiva de acesso

| Operação | Visitante | MEMBER | SECRETARY | ADMIN |
|---|---|---|---|---|
| Ler agenda/comunidades/publicações elegíveis/liturgia | Sim | Sim | Sim | Sim |
| Registrar Pix | Sim | Sim, vinculado ao próprio cadastro | Rota aceita sessão; não confundir com portal MEMBER | Rota aceita sessão |
| Perfil/exportação/troca de senha próprios | Não | Sim | Sim | Sim |
| Histórico e situação do dízimo do fiel | Não | Próprio | Não por endpoint MEMBER | Não por endpoint MEMBER |
| Excluir própria conta pelo `/me` | Não | Sim, com senha | Não | Não |
| Dashboard, consulta membros/contribuições | Não | Não | Sim | Sim |
| Conferir/cancelar contribuição pendente | Não | Não | Sim | Sim |
| Criar/editar/excluir agenda | Não | Não | Sim | Sim |
| Criar/editar/arquivar comunidades | Não | Não | Sim | Sim |
| Criar/editar/publicar/arquivar CMS e categorias | Não | Não | Sim | Sim |
| Excluir publicação | Não | Não | Não | Sim, confirmação + rascunho/arquivo |
| Criar/remover funcionários e consultar auditoria geral | Não | Não | Não | Sim |

Não há autorização granular configurável por usuário para cada ação editorial. ADMIN e SECRETARY têm permissão ampla de publicação. O módulo de membros oferece consulta/pesquisa, não um CRUD administrativo completo.

## Controles, evidências e limites

| Controle | Implementação real | Limitação/validação |
|---|---|---|
| Isolamento de titular | `/member/donations` filtra `member.userId = req.user.id`; `/me` usa o ID autenticado | Testes escritos de isolamento em integration.test.js; reexecução deve ser isolada |
| SQL Injection | Prisma e templates marcados `$executeRaw` parametrizados | ORM não torna todo SQL futuro seguro; proibir concatenação insegura |
| Validação / mass assignment | Funções constroem objetos de campos aceitos; cadastro público fixa role | Requer revisão em cada endpoint novo |
| XSS editorial | CMS aceita lista limitada de blocos de texto/URLs, sem HTML arbitrário; renderização React; metadados escapados | `cleanText` não é sanitizador genérico de HTML. Proteção depende da renderização como texto e allowlist |
| Uploads | Sharp inspeciona formato/pixels, rejeita múltiplas páginas, reencoda WebP; 4 MB entrada, 1 MB saída; equipe autorizada | Fotos externas por URL continuam possíveis; autorização de direitos exige comprovação institucional |
| Rascunhos e mídia | Consulta pública filtra data/status; imagem exige vínculo com publicação elegível ou staff | Compartilhar URL não autoriza leitura de rascunho |
| CORS | Lista de origens permitidas; métodos/cabeçalhos explícitos | CORS restringe navegadores, não substitui autenticação; ferramentas fora do navegador podem chamar API |
| CSRF | Bearer explícito, sem cookie autenticador enviado automaticamente | Não há token anti-CSRF dedicado; se migrar para cookies, redesenhar defesa. XSS ainda pode acessar sessionStorage |
| Brute force | Limite em memória por IP/conta/rota e bloqueio persistente HMAC em AuthThrottle | Parte em memória é por processo; escalar réplicas exige coordenar esse limite |
| Proxies | IP forwarded apenas de proxies confiáveis | Configurar corretamente para evitar bloquear todos como um IP ou aceitar IP forjado |
| Cabeçalhos | API: nosniff, Referrer-Policy, no-store; siteRoutes: CSP, DENY, Permissions-Policy | CSP do site depende de servir frontend por siteRoutes com PUBLIC_SITE_ORIGIN; não assumir no Vite ou hospedagem separada |
| Logs | Auditoria transacional de ações selecionadas; erros API não imprimem corpo/segredos | Não é SIEM nem trilha completa de cada login/leitura; IP e metadata exigem retenção |
| HTTPS | Configurações de origem/serviço validam aspectos HTTPS | Certificado e terminação TLS dependem do deploy; não comprovar apenas lendo código |

## Limitação das tentativas de autenticação

[throttle.js](../../backend/src/services/throttle.js) conta falhas em janela de 15 minutos, limiar 5 por conta e 25 por IP, com bloqueio inicial de 5 minutos e crescimento limitado a 24 horas. SQL faz contagem atômica. [auth-request-rate-limit.js](../../backend/src/services/auth-request-rate-limit.js) soma limite de requisições inclusive antes da checagem de senha (30 por IP/15 minutos; por conta depende da rota, login 10). Respostas 429 incluem `Retry-After`.

Login inválido usa resposta genérica e comparação contra hash fictício quando não há usuário. Cadastro retorna “e-mail já cadastrado”, portanto **a enumeração não é completamente eliminada** em todos os fluxos.

## Riscos para discutir com honestidade

| ID | Gravidade contextual | Evidência e recomendação | Estado |
|---|---|---|---|
| SEG-01 | Médio | Token em sessionStorage pode ser lido por JavaScript caso exista XSS; manter renderização segura/CSP e avaliar estratégia de sessão de produção | Risco residual; não é XSS confirmado |
| SEG-02 | Médio | Parte do rate limit em Map local; revisar coordenação antes de múltiplas instâncias | Limitação confirmada |
| SEG-03 | Médio | Recuperação/cadastro dependem de entrega externa; validar serviço real e plano de suporte antes de anunciar | Dependência confirmada, disponibilidade não certificada |
| SEG-04 | Baixo | Cadastro revela duplicidade de e-mail; avaliar mensagem neutra sem prejudicar usabilidade | Comportamento confirmado |
| SEG-05 | Médio | MFA não identificado para administradores; avaliar inclusão e operação segura de contas | Ausência confirmada, não prova invasão |
| SEG-06 | Alto se produção sem controles | Rotina comprovada de restauração, alertas e resposta a incidentes não demonstrada só pelo código | Risco operacional, confirmar implantação |

Não há base nesta análise para declarar exploração crítica confirmada. A gravidade operacional depende do ambiente e dos dados reais.

## Testes encontrados

[integration.test.js](../../backend/test/integration.test.js): perfis, expiração, revogação após remoção de funcionário, vinculação histórica por e-mail, recuperação, isolamento e falhas concorrentes. [donation-security.test.js](../../backend/test/donation-security.test.js): proxy confiável, rate limiting, CORS/idempotência, centavos, limite de senha e corpos inválidos. [publications-http.test.js](../../backend/test/publications-http.test.js): proteção editorial e mídia. Ler testes mostra intenção e cobertura escrita; a aprovação atual depende do resultado de execução registrado no material principal.

**“É seguro?”** “Há controles concretos e testes para vários riscos. Segurança também depende da hospedagem, atualizações, gestão de contas e acompanhamento. Não seria responsável prometer que é invulnerável.”

**“O link da secretaria sumiu; isso protege?”** “A remoção organiza a navegação. A segurança está no backend, que continua exigindo sessão e perfil autorizado mesmo pelo acesso direto.”
