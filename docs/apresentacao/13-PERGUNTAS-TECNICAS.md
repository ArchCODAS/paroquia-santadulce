# Perguntas técnicas — 50 perguntas baseadas no projeto

Básicas: 1–15. Intermediárias: 16–35. Avançadas: 36–50. A dificuldade é de explicação, não uma classificação de gravidade. As evidências referem-se ao código local analisado em 04/12/2026; consulte o capítulo 16 para saber quais verificações foram executadas nesta análise.

## 1. Quais linguagens são usadas? (básica)

**Resposta oral:** “A aplicação é JavaScript/JSX e CSS; TypeScript aparece nos testes E2E.”

**Explicação técnica:** React e Express usam módulos ES. A configuração TypeScript inclui e2e/**/*.ts e playwright.config.ts, sem checkJs global.

**Evidência e arquivos:** [tsconfig.audit.json](../../tsconfig.audit.json), [frontend/package.json](../../frontend/package.json), [backend/package.json](../../backend/package.json). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Então toda a aplicação tem tipagem estática?

**Limite da resposta:** Não. Não atribuir ao typecheck garantias sobre a aplicação JS.

## 2. É Next.js ou uma SPA? (básica)

**Resposta oral:** “É uma SPA React compilada pelo Vite.”

**Explicação técnica:** App.jsx interpreta pathname, usa pushState/popstate e carrega áreas com lazy/Suspense. Não há dependência Next ou React Router nos manifests.

**Evidência e arquivos:** [frontend/src/App.jsx](../../frontend/src/App.jsx), [frontend/package.json](../../frontend/package.json). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Como funciona refresh numa rota interna?

**Limite da resposta:** O host precisa servir corretamente a aplicação; modo servidor tem regras próprias.

## 3. Por que React e Express? (básica)

**Resposta oral:** “São escolhas compatíveis com interface dinâmica e uma API separada.”

**Explicação técnica:** Componentes reaproveitáveis e JavaScript nas duas camadas reduzem mudança de contexto. Essa é uma justificativa possível, não prova da motivação histórica.

**Evidência e arquivos:** [frontend/package.json](../../frontend/package.json), [backend/server.js](../../backend/server.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Não seria mais simples um CMS pronto?

**Limite da resposta:** A adequação depende da equipe; não é superioridade universal.

## 4. Por que não WordPress? (básica)

**Resposta oral:** “O projeto integra regras próprias de agenda, comunidades, contas e conciliação.”

**Explicação técnica:** WordPress poderia atender publicação institucional; esta implementação concentra regras numa API própria. Isso também cria obrigação de manutenção própria.

**Evidência e arquivos:** [backend/src/routes/publications.js](../../backend/src/routes/publications.js), [backend/src/routes/admin.js](../../backend/src/routes/admin.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Plugins resolveriam?

**Limite da resposta:** Possivelmente; não foi feita comparação de custo total ou prova de incompatibilidade.

## 5. Por que não PHP? (básica)

**Resposta oral:** “PHP seria uma alternativa válida; o código atual está em JavaScript.”

**Explicação técnica:** Não há limitação religiosa ou funcional que exija Node. Manter a stack atual evita uma reescrita desnecessária.

**Evidência e arquivos:** [backend/package.json](../../backend/package.json), [backend/server.js](../../backend/server.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Você sabe manter outra stack?

**Limite da resposta:** Responder conforme conhecimento pessoal, sem inventar experiência.

## 6. Como uma tela obtém dados? (básica)

**Resposta oral:** “Ela chama apiRequest, que usa fetch para a API.”

**Explicação técnica:** O helper define Accept, timeout de 15 segundos, interpreta JSON e propaga erros. Token é enviado explicitamente quando necessário.

**Evidência e arquivos:** [frontend/src/lib/api.js](../../frontend/src/lib/api.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Há cancelamento?

**Limite da resposta:** O helper combina sinais AbortSignal; cada consumidor precisa usá-los corretamente.

## 7. Onde ficam as regras de negócio? (básica)

**Resposta oral:** “No backend, principalmente rotas e serviços.”

**Explicação técnica:** Middlewares autenticam; serviços validam domínio; Prisma persiste. Rotas também coordenam transações, portanto não é arquitetura de camadas totalmente independente.

**Evidência e arquivos:** [backend/server.js](../../backend/server.js), [backend/src/routes/agenda.js](../../backend/src/routes/agenda.js), [backend/src/services/publications.js](../../backend/src/services/publications.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É Clean Architecture?

**Limite da resposta:** Não é correto aplicar esse rótulo integralmente.

## 8. Qual banco está sendo usado? (básica)

**Resposta oral:** “Prisma com provider MySQL; o ambiente local usa MariaDB.”

**Explicação técnica:** DATABASE_URL configura conexão. Schema versiona entidades e migrations SQL evoluem as tabelas.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [scripts/local-db.ps1](../../scripts/local-db.ps1). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É PostgreSQL?

**Limite da resposta:** Não nesta implementação; migração de engine exigiria trabalho.

## 9. O que o Prisma faz? (básica)

**Resposta oral:** “Converte operações do código em consultas ao banco e administra o schema.”

**Explicação técnica:** O client gerado expõe operações de modelos; há também SQL parametrizado para operações específicas.

**Evidência e arquivos:** [backend/src/db.js](../../backend/src/db.js), [backend/src/routes/admin.js](../../backend/src/routes/admin.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Não existe SQL escrito à mão?

**Limite da resposta:** Existe, inclusive atualização condicional da contribuição.

## 10. Como relaciona comunidade e evento? (básica)

**Resposta oral:** “AgendaEvent guarda communityId opcional com chave estrangeira.”

**Explicação técnica:** Também aceita local externo. onDelete Restrict evita remover comunidade que ainda tenha eventos vinculados.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [backend/src/routes/agenda.js](../../backend/src/routes/agenda.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** E os eventos antigos sem local?

**Limite da resposta:** A compatibilidade exige regularização, não atribuição automática à matriz.

## 11. Como impede duas matrizes? (básica)

**Resposta oral:** “Há uma chave única específica no mesmo modelo Community.”

**Explicação técnica:** matrixKey é opcional e único; a aplicação atribui a identificação conforme tipo. Não há tabela duplicada só para matriz.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [backend/src/services/communities.js](../../backend/src/services/communities.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** A constraint basta sozinha?

**Limite da resposta:** Sua semântica depende também da validação do tipo.

## 12. Há intenção de missa? (básica)

**Resposta oral:** “Não há módulo implementado.”

**Explicação técnica:** O schema não possui modelo de intenção e as rotas disponíveis não oferecem solicitação/confirmação de intenção.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [backend/server.js](../../backend/server.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Pode cobrar uma intenção?

**Limite da resposta:** Não há decisão pastoral ou fluxo técnico aprovado neste módulo inexistente.

## 13. Como o login funciona? (básica)

**Resposta oral:** “Confere credencial e contato verificado e emite token de curta duração.”

**Explicação técnica:** POST /api/login normaliza e-mail, limita tentativas e usa bcrypt.compare antes de createToken.

**Evidência e arquivos:** [backend/src/routes/auth.js](../../backend/src/routes/auth.js), [backend/src/middleware/auth.js](../../backend/src/middleware/auth.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Qual duração?

**Limite da resposta:** 15 minutos; não há refresh token identificado.

## 14. As senhas são criptografadas? (básica)

**Resposta oral:** “São armazenadas como hash bcrypt, não criptografia reversível.”

**Explicação técnica:** bcrypt.hash com custo 12 e salt permite verificar sem guardar texto original. Hash não é JWT e não é anonimização do usuário.

**Evidência e arquivos:** [backend/src/routes/auth.js](../../backend/src/routes/auth.js), [backend/src/services/change-password.js](../../backend/src/services/change-password.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Você recupera a senha antiga?

**Limite da resposta:** Não há mecanismo para ler o original; recuperação redefine a senha.

## 15. Onde guarda o token? (básica)

**Resposta oral:** “Em sessionStorage e estado React.”

**Explicação técnica:** readSession remove a chave legada de localStorage; requests protegidos usam Authorization Bearer.

**Evidência e arquivos:** [frontend/src/App.jsx](../../frontend/src/App.jsx), [frontend/src/lib/api.js](../../frontend/src/lib/api.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É um cookie HttpOnly?

**Limite da resposta:** Não. Scripts na origem podem acessar sessionStorage; XSS continua relevante.

## 16. O que o JWT contém? (intermediária)

**Resposta oral:** “Identificador, perfil e versão da sessão, com validade e emissor/audiência.”

**Explicação técnica:** HS256 é explicitamente permitido. loadSessionUser verifica assinatura e recarrega perfil/versão/verificação de contato no banco.

**Evidência e arquivos:** [backend/src/middleware/auth.js](../../backend/src/middleware/auth.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Confia só no role do token?

**Limite da resposta:** Não; usa a conta carregada do banco.

## 17. Logout revoga acesso? (intermediária)

**Resposta oral:** “Sim, no servidor ele altera a versão de sessão.”

**Explicação técnica:** Outros tokens da mesma conta ficam incompatíveis; frontend também limpa sua sessão.

**Evidência e arquivos:** [backend/src/routes/auth.js](../../backend/src/routes/auth.js), [frontend/src/App.jsx](../../frontend/src/App.jsx). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** E sem conexão no logout?

**Limite da resposta:** A UI pode encerrar só localmente e informa falha de confirmação; não afirmar revogação remota nesse caso.

## 18. Existe dois fatores? (intermediária)

**Resposta oral:** “Não há 2FA implementado.”

**Explicação técnica:** Confirmação por e-mail ou SMS valida cadastro/recuperação; não é uma segunda prova exigida a cada login.

**Evidência e arquivos:** [backend/src/routes/auth.js](../../backend/src/routes/auth.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** SMS de cadastro é MFA?

**Limite da resposta:** Não neste fluxo.

## 19. Como o fiel é bloqueado na secretaria? (intermediária)

**Resposta oral:** “A API exige perfil SECRETARY ou ADMIN nas rotas administrativas.”

**Explicação técnica:** staffOnly combina autenticação e requireRole; adminOnly restringe gestão de acessos e auditoria.

**Evidência e arquivos:** [backend/src/middleware/auth.js](../../backend/src/middleware/auth.js), [backend/src/routes/admin.js](../../backend/src/routes/admin.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Esconder o link resolve?

**Limite da resposta:** Não. A URL direta continua existindo, e autorização é obrigatória.

## 20. Um fiel pode consultar contribuição de outro? (intermediária)

**Resposta oral:** “O endpoint do fiel filtra pelo userId autenticado.”

**Explicação técnica:** GET /member/donations usa where member.userId=req.user.id, sem aceitar livremente um proprietário da query.

**Evidência e arquivos:** [backend/src/routes/profile.js](../../backend/src/routes/profile.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** E consultas da secretaria?

**Limite da resposta:** São outras rotas autorizadas com visibilidade operacional; precisam de governança de acesso.

## 21. Há recuperação de senha? (intermediária)

**Resposta oral:** “Sim, por código enviado a contato verificado.”

**Explicação técnica:** request-password-reset e reset-password usam expiração e hash de código; entrega depende de SMTP/SMS configurado.

**Evidência e arquivos:** [backend/src/routes/auth.js](../../backend/src/routes/auth.js), [backend/src/services/mailer.js](../../backend/src/services/mailer.js), [backend/src/services/sms.js](../../backend/src/services/sms.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Funciona sem provedor?

**Limite da resposta:** Não prometer envio externo sem configuração e teste de entrega.

## 22. Qual a proteção contra força bruta? (intermediária)

**Resposta oral:** “Há limite de requisições e bloqueio por falhas.”

**Explicação técnica:** AuthThrottle persiste contagens; middleware de entrada reduz repetição por IP. Escopo e configuração de proxy importam.

**Evidência e arquivos:** [backend/src/services/throttle.js](../../backend/src/services/throttle.js), [backend/src/services/auth-request-rate-limit.js](../../backend/src/services/auth-request-rate-limit.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É distribuído entre servidores?

**Limite da resposta:** Nem todos os limites em memória são globais; revisar escala horizontal.

## 23. Como evita SQL injection? (intermediária)

**Resposta oral:** “Usa Prisma e parâmetros nas consultas SQL específicas.”

**Explicação técnica:** A confirmação financeira usa tagged template de $executeRaw, não concatenação de valores do cliente.

**Evidência e arquivos:** [backend/src/routes/admin.js](../../backend/src/routes/admin.js), [backend/src/db.js](../../backend/src/db.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** ORM garante tudo?

**Limite da resposta:** Não; futuras queries raw precisam de revisão.

## 24. Como evita XSS no CMS? (intermediária)

**Resposta oral:** “O backend aceita conteúdo estruturado e valida tipos e links.”

**Explicação técnica:** O serviço normaliza blocos, e a renderização React apresenta elementos controlados. Não é um editor de HTML arbitrário.

**Evidência e arquivos:** [backend/src/services/publications.js](../../backend/src/services/publications.js), [frontend/src/components/Publications.jsx](../../frontend/src/components/Publications.jsx). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Usa Tiptap?

**Limite da resposta:** Não deduzir pela aparência; o editor atual é próprio.

## 25. Existe proteção CSRF? (intermediária)

**Resposta oral:** “A autenticação é Bearer explícita, não cookie de sessão automático.”

**Explicação técnica:** Isso reduz o vetor clássico de credencial enviada automaticamente entre sites; CORS controla origens permitidas.

**Evidência e arquivos:** [backend/server.js](../../backend/server.js), [frontend/src/lib/api.js](../../frontend/src/lib/api.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Há token CSRF?

**Limite da resposta:** Não identificado; não afirmar proteção absoluta, especialmente se o modelo de autenticação mudar.

## 26. Como funciona CORS? (intermediária)

**Resposta oral:** “O servidor aceita origens configuradas e rejeita as demais.”

**Explicação técnica:** PUBLIC_SITE_ORIGIN e config.origins participam da política; clientes sem Origin também podem chamar a API.

**Evidência e arquivos:** [backend/server.js](../../backend/server.js), [backend/src/config.js](../../backend/src/config.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** CORS substitui autenticação?

**Limite da resposta:** Não; ferramentas fora do navegador não são protegidas por essa política.

## 27. Há CSP e cabeçalhos de segurança? (intermediária)

**Resposta oral:** “Há cabeçalhos na API e CSP no modo de servir o site.”

**Explicação técnica:** server.js aplica nosniff e Referrer-Policy; site.js trata páginas do build quando PUBLIC_SITE_ORIGIN está definido.

**Evidência e arquivos:** [backend/server.js](../../backend/server.js), [backend/src/routes/site.js](../../backend/src/routes/site.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Também no host estático?

**Limite da resposta:** Precisa configurar o host; não presumir herança dos cabeçalhos Express.

## 28. Como são enviados arquivos? (intermediária)

**Resposta oral:** “Publicações recebem bytes e processam imagem no servidor.”

**Explicação técnica:** Rota protegida aceita raw até 4 MB e Sharp reprocessa; PublicationMedia guarda bytes em MediumBlob.

**Evidência e arquivos:** [backend/src/routes/publications.js](../../backend/src/routes/publications.js), [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Arquivos ficam num S3?

**Limite da resposta:** Não nesta implementação; mídia no banco afeta tamanho e backups.

## 29. Uma imagem de rascunho é pública? (intermediária)

**Resposta oral:** “A rota de mídia verifica vínculo e visibilidade.”

**Explicação técnica:** publication-media usa autenticação opcional e elegibilidade das publicações; mídia não é simplesmente pasta estática pública.

**Evidência e arquivos:** [backend/src/routes/publications.js](../../backend/src/routes/publications.js), [backend/src/services/publications.js](../../backend/src/services/publications.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Pode vazar se ligada a artigo publicado?

**Limite da resposta:** Compartilhamento de mídia depende dos vínculos públicos; explicar a política real, não sigilo universal.

## 30. Como agenda uma notícia? (intermediária)

**Resposta oral:** “A consulta pública decide pela data e status.”

**Explicação técnica:** SCHEDULED com publishAt atingido pode ficar elegível sem job atualizar o enum. expiresAt controla retirada de avisos.

**Evidência e arquivos:** [backend/src/services/publications.js](../../backend/src/services/publications.js), [backend/src/routes/publications.js](../../backend/src/routes/publications.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É necessário cron?

**Limite da resposta:** Não para essa elegibilidade; isso não é atualização por push de abas já abertas.

## 31. Existe estado EXPIRED no banco? (intermediária)

**Resposta oral:** “Expiração é derivada, não um enum persistido.”

**Explicação técnica:** PublicationStatus possui DRAFT, SCHEDULED, PUBLISHED, UNPUBLISHED e ARCHIVED; status exibido pode refletir datas.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [backend/src/services/publications.js](../../backend/src/services/publications.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Por que derivar?

**Limite da resposta:** Evita depender de processo permanente; requer consultas e UI consistentes.

## 32. Quem pode excluir notícia? (intermediária)

**Resposta oral:** “A exclusão definitiva é restrita a administrador e condições do registro.”

**Explicação técnica:** DELETE /admin/publications/:id usa adminOnly; publicação/edição usam staffOnly.

**Evidência e arquivos:** [backend/src/routes/publications.js](../../backend/src/routes/publications.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Há permissão individual por autor?

**Limite da resposta:** Não afirmar ACL editorial granular além dos papéis e regras implementados.

## 33. Como evita sobrescrever edição? (intermediária)

**Resposta oral:** “Usa revisão esperada baseada em updatedAt.”

**Explicação técnica:** Serviço readExpectedRevision e comparação com versão atual retornam conflito quando uma revisão enviada está desatualizada.

**Evidência e arquivos:** [backend/src/services/record-revision.js](../../backend/src/services/record-revision.js), [backend/src/routes/publications.js](../../backend/src/routes/publications.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É obrigatório enviar revisão em todos módulos?

**Limite da resposta:** Não generalizar: verifique a exigência na rota. O helper aceita ausência como null.

## 34. Membros tem CRUD administrativo? (intermediária)

**Resposta oral:** “O painel oferece principalmente consulta e busca.”

**Explicação técnica:** GET /admin/members limita a 100 registros; não há ali endpoints de criação/edição geral de membros.

**Evidência e arquivos:** [backend/src/routes/admin.js](../../backend/src/routes/admin.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Posso corrigir contato verificado pela secretaria?

**Limite da resposta:** A mensagem da UI orienta atendimento, mas não prova ferramenta administrativa completa para isso.

## 35. Como datas são tratadas? (intermediária)

**Resposta oral:** “São instantes para eventos e calendário local nas consultas.”

**Explicação técnica:** Agenda usa utilitários paroquiais com America/Sao_Paulo; liturgia e publicações usam America/Bahia em suas rotinas.

**Evidência e arquivos:** [backend/src/parish-time.js](../../backend/src/parish-time.js), [frontend/src/lib/format.js](../../frontend/src/lib/format.js), [frontend/src/lib/liturgical-date.js](../../frontend/src/lib/liturgical-date.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** São sempre o mesmo fuso?

**Limite da resposta:** Hoje podem coincidir em offset; não tratar nomes como garantia eterna de equivalência.

## 36. Horário habitual gera missa automaticamente? (avançada)

**Resposta oral:** “Não.”

**Explicação técnica:** CommunityMassSchedule registra dia, horário, frequência e validade; AgendaEvent registra ocorrência concreta.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [backend/src/services/communities.js](../../backend/src/services/communities.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Há recorrência de eventos?

**Limite da resposta:** Não há geração e edição de série recorrente implementadas.

## 37. Qual API litúrgica utiliza? (avançada)

**Resposta oral:** “Dancrf, endpoint V2 da Liturgia Diária.”

**Explicação técnica:** liturgy-provider centraliza URL controlada, consulta por data e validação da resposta.

**Evidência e arquivos:** [backend/src/services/liturgy-provider.js](../../backend/src/services/liturgy-provider.js), [backend/src/routes/liturgy.js](../../backend/src/routes/liturgy.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É uma API oficial da Igreja?

**Limite da resposta:** Não há comprovação desse caráter institucional.

## 38. Como o cache litúrgico funciona? (avançada)

**Resposta oral:** “Em memória por data, com deduplicação de chamadas.”

**Explicação técnica:** createLiturgyService mantém Map limitado a 64 entradas; frescor 12 horas e fallback da mesma data até limite stale.

**Evidência e arquivos:** [backend/src/services/liturgy.js](../../backend/src/services/liturgy.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Persiste após reiniciar?

**Limite da resposta:** Não. Sem Redis ou tabela de cache implementada.

## 39. Como impede mostrar o dia errado? (avançada)

**Resposta oral:** “Consulta data explícita e confere a data retornada.”

**Explicação técnica:** bahiaDate usa America/Bahia; normalizeLiturgy compara payload.data com a data solicitada; aceita janela de ±366 dias.

**Evidência e arquivos:** [backend/src/services/liturgy.js](../../backend/src/services/liturgy.js), [frontend/src/lib/liturgical-date.js](../../frontend/src/lib/liturgical-date.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** E uma aba aberta à meia-noite?

**Limite da resposta:** Há mecanismos de atualização no frontend; cenário temporal deve ser validado, não inferido só da UI.

## 40. Como lida com API fora do ar? (avançada)

**Resposta oral:** “Timeout, limites e cache elegível da mesma data.”

**Explicação técnica:** O provider delimita resposta e falhas; serviço diferencia data inválida, não encontrada e indisponível.

**Evidência e arquivos:** [backend/src/services/liturgy-provider.js](../../backend/src/services/liturgy-provider.js), [backend/src/services/liturgy.js](../../backend/src/services/liturgy.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Usa o Evangelho de ontem?

**Limite da resposta:** Não deve apresentar outra data como atual; ausência resulta em mensagem.

## 41. Tem autorização dos textos? (avançada)

**Resposta oral:** “Uma flag habilita a função, mas não comprova direitos.”

**Explicação técnica:** fullText depende da configuração e atribuição; licença do código da API não equivale a licença dos textos.

**Evidência e arquivos:** [backend/src/services/liturgy.js](../../backend/src/services/liturgy.js), [LITURGIA.md](../../LITURGIA.md). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Quem confirmou a autorização?

**Limite da resposta:** Não atribuir autorização a pessoa ou entidade sem documento comprobatório.

## 42. Há Pix dinâmico e QR Code? (avançada)

**Resposta oral:** “Não há integração bancária nem geração EMV identificada.”

**Explicação técnica:** POST /donations/pix grava a chave configurada em pixCode; o nome do campo não torna o valor um payload bancário.

**Evidência e arquivos:** [backend/src/routes/donations.js](../../backend/src/routes/donations.js), [frontend/src/components/TitheForm.jsx](../../frontend/src/components/TitheForm.jsx). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Como ocorre o pagamento?

**Limite da resposta:** Fora do sistema, no banco; o site registra instruções e pendência.

## 43. Como valores monetários são guardados? (avançada)

**Resposta oral:** “Decimal(10,2) no banco com validação de entrada.”

**Explicação técnica:** parseDonationAmount limita formato e mínimo; respostas convertem valores para Number, enquanto persistência usa Decimal.

**Evidência e arquivos:** [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [backend/src/services/donation-rules.js](../../backend/src/services/donation-rules.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Tudo usa aritmética decimal no JS?

**Limite da resposta:** Não afirmar isso; o armazenamento decimal não elimina todo risco de cálculo futuro em ponto flutuante.

## 44. Como impede contribuição duplicada? (avançada)

**Resposta oral:** “Usa Idempotency-Key única e compara o conteúdo da tentativa.”

**Explicação técnica:** Reenvio compatível retorna o existente; chave reutilizada para outro conteúdo dá conflito. P2002 trata corrida de unicidade.

**Evidência e arquivos:** [backend/src/routes/donations.js](../../backend/src/routes/donations.js), [backend/src/services/donation-rules.js](../../backend/src/services/donation-rules.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Impede duas transferências bancárias?

**Limite da resposta:** Não; só evita repetição de registro sob a mesma chave, não controla o banco.

## 45. Duas pessoas podem confirmar a mesma pendência? (avançada)

**Resposta oral:** “A atualização financeira exige status ainda PENDING.”

**Explicação técnica:** UPDATE condicional dentro de transação e auditoria permite que a segunda operação receba conflito.

**Evidência e arquivos:** [backend/src/routes/admin.js](../../backend/src/routes/admin.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** É uma confirmação bancária?

**Limite da resposta:** Não; atomicidade administrativa não prova recebimento.

## 46. O que acontece ao excluir conta? (avançada)

**Resposta oral:** “Há exclusão da conta e anonimização do membro quando existe histórico financeiro.”

**Explicação técnica:** DELETE /me exige senha; preserva contribuições e limpa identificadores do perfil, mas trilhas e registros públicos não vinculados têm outros tratamentos.

**Evidência e arquivos:** [backend/src/routes/profile.js](../../backend/src/routes/profile.js). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Isso cumpre toda solicitação LGPD?

**Limite da resposta:** Não necessariamente; retenção e outros registros precisam de análise institucional.

## 47. Como é o SEO? (avançada)

**Resposta oral:** “Há metadados no frontend e modo servidor para páginas públicas.”

**Explicação técnica:** site.js fornece sitemap e HTML com metadados e regras de visibilidade; depende de PUBLIC_SITE_ORIGIN e build servido.

**Evidência e arquivos:** [backend/src/routes/site.js](../../backend/src/routes/site.js), [frontend/src/App.jsx](../../frontend/src/App.jsx). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Garante aparecer no Google?

**Limite da resposta:** Não; configuração, indexação e ranqueamento são questões distintas.

## 48. Quais testes comprovam qualidade? (avançada)

**Resposta oral:** “Há unitários Node, integração e E2E Playwright, além de lint e typecheck.”

**Explicação técnica:** As suítes cobrem domínio e jornadas, mas resultados precisam ser associados à execução e versão verificadas.

**Evidência e arquivos:** [backend/package.json](../../backend/package.json), [playwright.config.ts](../../playwright.config.ts), [e2e/publications.spec.ts](../../e2e/publications.spec.ts). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Passaram todos hoje?

**Limite da resposta:** Consulte capítulo 16: não confundir existência, histórico e execução atual.

## 49. Quantos usuários suporta? (avançada)

**Resposta oral:** “Ainda não há capacidade de produção comprovada para prometer.”

**Explicação técnica:** Consultas limitadas, índices e lazy loading ajudam; listas sem paginação, mídia no banco e limites locais podem exigir evolução.

**Evidência e arquivos:** [backend/src/routes/admin.js](../../backend/src/routes/admin.js), [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma), [frontend/src/App.jsx](../../frontend/src/App.jsx). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Suporta mil simultâneos?

**Limite da resposta:** Precisaria de teste de carga no hardware e configuração finais; não inventar número.

## 50. Como outro desenvolvedor assume? (avançada)

**Resposta oral:** “Com repositório, documentação, ambientes e responsabilidades transferidos.”

**Explicação técnica:** README, OPERATIONS, scripts, manifests, locks e migrations orientam reprodução. Ferramentas de IA não substituem esse processo.

**Evidência e arquivos:** [README.md](../../README.md), [backend/OPERATIONS.md](../../backend/OPERATIONS.md), [package.json](../../package.json). Examine as funções/rotas citadas na explicação; a presença do código não substitui reteste.

**Pergunta complementar:** Quem responde por incidentes e manutenção?

**Limite da resposta:** É decisão institucional; este código não estabelece contrato, titularidade ou SLA.

