# Auditoria técnica da Paróquia Santa Dulce

30 de novembro de 2026 · Validação em ambiente local isolado no Windows

## Resumo executivo

O projeto já compilava e tinha sete migrations Prisma. A configuração inicial da suíte executava sete testes sem banco e pulava a integração. Quando executada no MariaDB isolado, a integração falhou por uma variável indefinida. A agenda publicava qualquer evento imediatamente, a secretaria e a administração compartilhavam um perfil, e a recuperação de senha aceitava como destino um e-mail que uma conta confirmada por SMS ainda não havia validado.

O sistema passou a operar com as bases separadas de desenvolvimento, integração e navegador. Foram adicionadas três migrations que preservam dados históricos, um seed repetível e testes de navegador para visitante, fiel, secretaria e administração. As jornadas de cadastro, recuperação, contribuição e conciliação usaram exclusivamente contas, contatos e chave Pix fictícios.

Permanecem dependências de publicação relacionadas aos dados institucionais, à hospedagem, ao provisionamento dos provedores de comunicação e aos limites compartilhados entre réplicas. A conciliação continua manual.

## Arquitetura e inventário

| Camada | Componentes e funcionamento |
| --- | --- |
| Site público | React 19 e Vite 8. Página inicial, comunidade, agenda mensal, formulário Pix, rodapé e contato, privacidade, termos, reembolsos, cookies e página de URL inexistente. |
| Portal do fiel | Login, cadastro e confirmação, reenvio do código, recuperação, edição do perfil e preferências, exportação e exclusão, contribuição, histórico, indicador de dízimo e logout. |
| Secretaria | Agenda com estado de publicação, gestão financeira, pesquisa de fiéis, perfil próprio e troca de senha. |
| Administração | Recursos da secretaria, criação e revogação de acessos administrativos e consulta da trilha de auditoria. |
| API | Node.js 24, Express 5, Prisma Client, validação e serialização de dados, CORS, JWT, bcrypt, controle de perfis, auditoria, controles de volume e verificação de saúde. |
| Banco | MariaDB 13.0.2 local, compatível com o provedor MySQL do Prisma 5.22. Modelos `User`, `Member`, `AgendaEvent`, `Donation`, `AuditLog` e `AuthThrottle`. |
| Integrações | SMTP via Nodemailer, gateway SMS por webhook e indicação de chave Pix para pagamento manual. O ambiente Playwright recebe os dois canais em loopback. |
| Ambientes | Dev com Vite e proxy `/api`, build estático em `frontend/dist`, API configurada por variáveis privadas e três schemas Prisma isolados. |

| Acesso à API | Superfícies verificadas |
| --- | --- |
| Público | `GET /health`, `GET /agenda`, `POST /login`, `/register`, `/verify-account`, `/resend-verification`, `/request-password-reset`, `/reset-password` e `/donations/pix`, sob o prefixo `/api`. |
| Autenticado | `GET/PATCH /me`, `GET /me/export`, `POST /me/change-password` e `POST /logout`. |
| Fiel | `DELETE /me`, `GET /member/donations` e `GET /member/tithe-status` com escopo de conta. |
| Secretaria e administração | `GET /admin/dashboard`, `/admin/members`, `/admin/donations`, `/admin/agenda`, operações de agenda, conciliação por `PATCH` e atalho compatível de troca de senha. |
| Administração | `GET/POST /admin/users`, `DELETE /admin/users/:id` e `GET /admin/audit-logs`. |

As variáveis privadas cobrem URL do banco, segredos JWT e de limitação, origem CORS, proxies confiáveis, chave Pix, SMTP e webhook. O frontend recebe apenas URL pública da API e dados institucionais. A pasta de trabalho recebida não contém metadados Git. O inventário de alterações foi levantado a partir dos arquivos efetivamente trabalhados.

## Resultados da validação

**43 verificações executadas, 43 aprovadas, 0 reprovadas, 0 canceladas e 0 ignoradas. Taxa de aprovação de 100% na execução final.**

| Suíte | Executadas | Aprovadas |
| --- | ---: | ---: |
| Unidade e contratos HTTP sem banco | 10 | 10 |
| Integração HTTP e banco real | 10 | 10 |
| Navegador Chromium sobre o build de produção | 23 | 23 |
| **Total** | **43** | **43** |

O total de integração segue a contagem do Node, que inclui a entrada da suíte HTTP com seus sete casos e os dois testes de banco. Build, lint, tipagem da suíte e auditoria de dependências são verificações adicionais. Os testes de navegador conferiram erros no console e falhas de rede, incluindo as falhas de conexão e de módulo provocadas deliberadamente.

Uma rodada adicional no servidor de desenvolvimento reaprovou a conciliação e a recuperação de módulo. Esses dois casos repetidos não integram o total da execução final.

As larguras verificadas foram **320, 375, 425, 768, 1024, 1440 e 1920 px**. Elas cobriram a navegação pública, as telas de login, a conciliação e o portal do fiel. A verificação dos layouts autenticados reutiliza uma sessão por persona para respeitar a limitação de logins. As tabelas largas usam rolagem na própria região. O axe aplicou as regras WCAG 2 e 2.1 A/AA pertinentes às páginas analisadas.

| Persona | Jornadas e casos exercitados |
| --- | --- |
| Visitante | Página inicial, navegação e menu por teclado, âncoras, meses anterior e seguinte, agenda vazia, falha de conexão e nova tentativa, exclusão de rascunhos da agenda pública, quatro páginas legais, voltar e avançar, recarregamento, preferências de cookies, página inexistente, login como barreira e respostas `401` em APIs privadas. Formulário de contribuição com contatos alternativos, valor abaixo do mínimo, valor válido, cópia da chave e início de novo registro. |
| Fiel | Cadastro por e-mail e telefone, confirmação obrigatória, reenvio, código inválido, cadastro duplicado, login inválido, recarregamento, atualização de perfil, exportação sem segredos, recuperação por contato confirmado, troca de senha, contribuição Pix, histórico e isolamento de outra conta. Logout e revogação entre sessões no navegador. Expiração efetiva do JWT conferida por integração. Exclusão e anonimização verificadas no navegador e na API. |
| Secretaria | Login, pesquisa por telefone, painel, métricas financeiras, filtros por usuário ou referência, status, tipo e período, ordenação, página seguinte/anterior, resultado vazio, aprovação, cancelamento com justificativa, centavos, idempotência e transição inválida. Cadastro, edição, publicação, despublicação e remoção de agenda, com comparação de visibilidade pública. Contas e trilha administrativa bloqueadas no backend. |
| Administração | Criação de conta da secretaria, login da conta criada, alteração de perfil, remoção e revogação da sessão aberta. Consulta de auditoria. A integração verifica que a exclusão do portal do fiel rejeita contas administrativas e que a rota de acessos rejeita remoções de fiéis. |

Fluxos associados a elementos sem ação operacional foram avaliados pelo código e pelo estado da página, incluindo dados institucionais condicionais, contato `mailto:`/`tel:` e metadados legais. Envio de imagens, gestão de um CMS, gráficos e liquidação por PSP não são superfícies da implementação. A secretaria oferece pesquisa de fiéis, enquanto edição e exclusão cadastral ocorrem no portal do titular. Os indicadores financeiros existentes são cartões de resumo e tabelas.

## Problemas encontrados e correções

| ID | Área e gravidade | Reprodução ou verificação | Comportamento esperado e observado | Causa raiz | Correção e estado |
| --- | --- | --- | --- | --- | --- |
| AUD-01 | Suíte e ambiente · Alta | Rodar `npm test` inicial. Reexecutar com base isolada configurada. | A suíte deveria exercitar a persistência. Inicialmente saltou a integração, que depois falhou com `ReferenceError` de `testIp`. | Configuração de teste misturada com `.env` e variável ausente no teste. | Configurações isoladas, teste refeito, comando de provisionamento e suíte Playwright. Corrigido. |
| AUD-02 | Autorização · Alta | Comparar rotas administrativas e a operação de remoção de contas. Verificar o contrato com os três perfis reais. | Operações da secretaria e ações privilegiadas devem ter papéis distintos. A versão anterior possuía apenas `ADMIN` e `MEMBER`, e a remoção administrativa aceitava um ID de fiel. | Guardas com perfil único e remoção sem escopo de perfil. | Papel `SECRETARY`, política de permissões no backend e visibilidade coerente na UI. Remoção administrativa limitada a contas de trabalho e auditada em transação. Corrigido. |
| AUD-03 | Recuperação e cadastro · Alta | Revisar os destinos usados em recuperação e os vínculos de membros históricos. Testar confirmação SMS normal e recuperação. | Somente contatos comprovados devem receber códigos de recuperação, e a titularidade histórica depende de confirmação por e-mail. O código anterior enviava recuperação ao e-mail cadastrado de uma conta SMS e vinculava o registro histórico antes da confirmação. | Confirmação genérica e associação antecipada pelo endereço informado. | Entrega por canal confirmado, telefone já verificado protegido contra mudança direta, associação histórica após verificação e invalidação de códigos antigos afetados. Corrigido. |
| AUD-04 | Sessões e senha · Alta | Revisar login, troca, recuperação, logout e concorrência em solicitações de códigos. Gerar uma sessão fictícia expirada e reabrir uma sessão revogada. | Códigos precisam ser consumidos uma vez e a aplicação deve distinguir expiração de credenciais incorretas ou falta de rede. Havia atualização concorrente sem conferência do estado anterior e mensagens de expiração indevidas. | Atualizações desacopladas e tratamento frontend genérico de `401`. | Atualizações condicionais, verificação de versão de sessão, limitação de falhas por conta/IP e feedback de sessão separado. Novas senhas respeitam o limite em bytes do bcrypt. Corrigido. |
| AUD-05 | Financeiro · Alta | Criar solicitações Pix idênticas simultâneas e tentar aprovar uma pendência em paralelo. Verificar valor com mais de dois decimais. | Espera-se um registro idempotente e uma transição com uma única auditoria. O registro aceitava arredondamento e uma corrida de conciliação reproduzida devolveu `500`. | Validação monetária por número genérico e corrida entre leituras, escrita e trilha. | Centavos validados antes da gravação, unicidade e recuperação de disputa, atualização condicional e transação com auditoria. Resposta concorrente previsível. Corrigido. |
| AUD-06 | Agenda · Alta | Criar um evento, consultar a agenda pública e enviar uma data inexistente como 30 de fevereiro. | Rascunhos devem ser privados e datas inválidas rejeitadas. Antes qualquer evento aparecia e datas impossíveis podiam virar outra data. | Agenda sem publicação e conversão permissiva de datas. | Estado de publicação, consulta pública com índice, validação de calendário e horário de São Paulo. Eventos legados conservaram a visibilidade. Corrigido. |
| AUD-07 | API e dependências · Alta | Enviar um JSON incompleto no contrato local e rodar `npm audit` nos manifestos. | Entrada inválida deve retornar erro de cliente sem registrar o corpo. A API devolvia `500` e o tratamento imprimia detalhes. O inventário apontou 7 alertas no backend, incluindo 1 crítico, e 7 no frontend. | Tratamento genérico de falhas e versões antigas do servidor e das ferramentas. | Retornos `400/413` apropriados, log sanitizado, atualização de dependências e lockfiles. Três inventários npm com zero alertas na checagem final. Corrigido. |
| AUD-08 | Privacidade · Alta | Exportar um perfil fictício, excluir uma conta com histórico e verificar o registro financeiro. | A exportação deve incluir os dados do titular sem segredos, e a exclusão deve preservar somente o histórico financeiro necessário. O processo anterior mantinha risco de associações desatualizadas durante a exclusão. | Exclusão e anonimização dependentes de leituras prévias e campos redundantes de contato. | Exclusão condicionada ao estado da sessão, anonimização transacional, limpeza de contatos redundantes e auditoria. Corrigido. |
| AUD-09 | Busca e desempenho · Média | Navegar pela conciliação, alternar filtros e mudar de página. Conferir a consulta de resumo e os planos por `EXPLAIN`. | Busca e ordenação devem ser previsíveis e erros de requisições independentes precisam persistir. A lista tinha filtros limitados, e resultados tardios podiam sobrescrever feedback. | Busca e ordenação parciais, múltiplas consultas de contagem e controle de estado compartilhado. | Busca, ordenação estável, contagem e página consistentes, agregação única de resumo, novos índices e estados de carregamento independentes. Corrigido. |
| AUD-10 | Navegação e UX · Média | Abrir URL desconhecida ou passar pelo login, erro de perfil e recuperação. | A URL desconhecida deveria exibir o erro. O portal deveria manter ações acessíveis e funcionar com controle de foco. Inicialmente a URL abria a home e erros podiam ocultar os formulários. | Registro de rotas incompleto, formulários duplicados e estados de erro compartilhados. | Página 404 visual, navegação semântica, auth compartilhada, modais de confirmação, contribuição no portal e manutenção do formulário após erro. Corrigido. |
| AUD-11 | Acessibilidade · Média | Rodar axe nas páginas públicas e autenticadas com a faixa de cookies visível. | Texto normal precisa atingir contraste de 4,5:1. Os textos introdutórios, o acesso da secretaria e páginas legais foram sinalizados. | Herança de cor no menu e fundo escuro atrás de áreas legais transparentes. | Ajuste de cor, reserva de espaço no rodapé, foco e navegação por teclado. Introdução autenticada passou de 4,36:1 a 6,40:1. Corrigido. |
| AUD-12 | Operação e ativos · Média | Executar criação e restauração, simular falha do utilitário de dump e medir o recurso de logotipo. | Backups válidos devem aparecer apenas ao concluir. O site transferia 296.898 bytes de logo para um espaço pequeno. | Escrita direta do dump final e uso de imagem de origem no cabeçalho. | Publicação atômica do dump, diagnóstico independente de banco/HTTP e derivação de 6.248 bytes com identidade preservada. Corrigido. |
| AUD-13 | Exibição financeira e foco · Média | Inspecionar a captura da tabela após confirmar ou cancelar uma contribuição. | Tipo e valor devem ficar em uma linha na célula. O foco deve voltar à área de conciliação quando a ação sai da tabela. A captura mostrou centavos quebrados e foco no início da página. | Quebra global de palavras e remoção do botão que abriu o diálogo. | Preservação da linha nas células de tipo e valor e direcionamento do foco ao título da lista. Corrigido. |
| AUD-14 | Recuperação do portal · Média | Abrir o portal quando o arquivo JavaScript do painel está temporariamente indisponível. | O portal deve continuar apresentando uma forma de tentar novamente. O erro observado durante a troca do build produziu uma tela vazia. | Carregamento assíncrono protegido por Suspense sem captura de erro. | Interface de recuperação com recarregamento e teste de regressão para falha de módulo. Corrigido. |

## Banco de dados

| Objeto | Estrutura anterior e nova |
| --- | --- |
| `User` | `ADMIN` e `MEMBER` passaram a conviver com `SECRETARY`. Índice composto de perfil e data para listagem. Chaves, unicidade de e-mail e versão de sessão preservadas. |
| `Member` | Vínculo opcional e único com `User` preservado. O cadastro valida a titularidade antes de associar dados históricos. A exclusão apaga a ficha sem movimentações ou a anonimiza quando há registros financeiros. |
| `AgendaEvent` | Campo booleano `published` com valor inicial de rascunho e índice `(published, startsAt)`. Eventos anteriores à migration foram mantidos públicos. |
| `Donation` | Continua em `DECIMAL(10,2)`, com referência e chave de idempotência únicas. Check de valor positivo, índice de data e índices de histórico e dízimo por membro. O requisito de R$ 5,00 aplica-se a registros novos pela API. |
| `AuditLog` | Índice de data para consulta geral. Alterações de agenda, conciliação e gestão de contas gravam o estado e a auditoria na transação. Chaves estrangeiras opcionais conservam histórico quando uma conta é removida. |
| `AuthThrottle` | Continuidade do modelo persistente com atualização concorrente e bloqueios por conta e IP. |

As migrations `20261130100000_staff_agenda_and_query_indexes`, `20261130110000_require_positive_donations` e `20261130120000_invalidate_unverified_email_reset_codes` são incrementais. A terceira invalida desafios legados emitidos sob a regra anterior para contas verificadas por SMS sem e-mail confirmado. As sete migrations originais foram mantidas.

O upgrade em uma base separada com dados sintéticos legados preservou o evento público, a contribuição aprovada de R$ 123,45, sua referência e seu vínculo. O Prisma validou o schema e a comparação com a estrutura migrada retornou `No difference detected`. O `EXPLAIN` selecionou os índices da agenda pública, do histórico do membro e da lista de auditoria.

Os bancos de integração e E2E foram recriados depois de restaurar seus respectivos dumps em schemas provisórios e comparar os checksums de sete tabelas. A instância foi parada e reiniciada, e os sete checksums do ambiente de desenvolvimento coincidiram. Após reiniciar a aplicação, a API retornou outra vez a contribuição confirmada de R$ 40,80 e a agenda pública. Foram testadas a recusa do reset de desenvolvimento, o bloqueio de seeds de exemplo em produção e a proibição de leitura cruzada entre usuários das bases.

Veja os [comandos de instalação e execução](README.md) e o [procedimento de backup, restauração e migração](backend/OPERATIONS.md).

## Segurança e limites de publicação

- As operações protegidas usam `Authorization: Bearer` e verificação de sessão no backend. O token é armazenado na sessão da aba. A API autentica o usuário atual e recusa perfis indevidos. O navegador não envia o token automaticamente como um cookie. O CORS usa origens explícitas, e a API retorna `Cache-Control: no-store` para suas respostas.
- Os dados consultados passam por parâmetros Prisma. Os componentes React renderizam texto e o código não inclui edição de HTML livre ou upload de arquivos. A validação cobre datas, perfil, campos obrigatórios, corpo/tamanho das requisições e valores financeiros.
- Os bloqueios de tentativa de autenticação usam a base. Os limites de envio de códigos e de contribuição pública operam por processo. Para implantar múltiplas réplicas, o limite desses endpoints exige armazenamento compartilhado. A compatibilidade de login com senhas históricas de bcrypt é mantida até mudança ou redefinição.
- A verificação usa SMTP e gateway SMS de teste locais. A entrega por provedores reais, HTTPS, cabeçalhos servidos pelo host estático, credenciais e a política de cache de produção dependem do ambiente de publicação. As páginas legais e o rodapé precisam dos dados institucionais validados. O status HTTP 404 de uma URL inicial depende da configuração do host.
- A transição de contribuição é conferida nos dados da API e nos registros de auditoria. A chave Pix fictícia permitiu validar registro e cópia. A confirmação bancária automática e a capacidade de manter carga prolongada em infraestrutura de produção não fazem parte das evidências locais.

## UX, responsividade e desempenho

A identidade visual e as imagens originais foram preservadas. O menu reduzido fecha com `Escape` e devolve o foco. Os formulários expõem mensagens de carregamento e erro, botões ficam indisponíveis durante operações em andamento e os diálogos exibem a confirmação no contexto da ação. A agenda usa o fuso da paróquia e salva o mês no histórico. A navegação inclui links acionáveis e controles por teclado.

| Evidência visual | Antes | Depois |
| --- | --- | --- |
| Página inicial 320 px | [Inicial](.local/auditoria/antes/inicio-320.png) | [Inicial](.local/auditoria/depois/inicio-320.png) |
| Página inicial 1440 px | [Inicial](.local/auditoria/antes/inicio-1440.png) | [Inicial](.local/auditoria/depois/inicio-1440.png) |
| URL inexistente 320 px | [Página inicial indevida](.local/auditoria/antes/404-320.png) | [Página 404](.local/auditoria/depois/404-320.png) |
| Portal e conciliação | — | [Portal do fiel](.local/auditoria/depois/portal-fiel-1440.png) · [Conciliação](.local/auditoria/depois/conciliacao-1440.png) |

O JavaScript inicial caiu de 262,19 kB para 234,34 kB. Os módulos de painel, portal e troca de senha são carregados sob demanda. A transferência do logotipo passou de 296.898 para 6.248 bytes. Uma amostra do navegador sobre o build local registrou 131 ms para carregamento do documento e 8 ms para a consulta da agenda. As medições foram realizadas com dados pequenos e serviços em loopback.

| Rota medida | Respostas `2xx` | p50 | p95 |
| --- | ---: | ---: | ---: |
| Saúde da API | 30/30 | 11,9 ms | 25,4 ms |
| Agenda pública | 30/30 | 10,9 ms | 16,6 ms |
| Resumo financeiro | 30/30 | 17,1 ms | 25,9 ms |
| Primeira página da conciliação | 30/30 | 27,2 ms | 33,1 ms |

A rodada enviou até 10 requisições concorrentes após um aquecimento por rota. A validação cobre a estabilidade sob rajadas curtas, a consistência das escritas concorrentes, o perfil de carregamento inicial e a ausência de erros inesperados nos cenários concluídos. Variações de rede externa, escalabilidade de produção e vazamentos que exigem teste prolongado permanecem sem medição.

## Alterações no código

| Grupo | Arquivos e justificativa |
| --- | --- |
| Banco e operação | Novas migrations em `backend/prisma/migrations/`, `scripts/local-db.ps1` e `backend/test/database.test.js`. Atualizados schema, seed, exemplos de teste, monitor, backup e `backend/OPERATIONS.md`. |
| API | Novos `backend/src/parish-time.js` e `backend/src/services/change-password.js`. Atualizados `server.js`, `utils.js`, middleware de autenticação, cinco roteadores e serviços de auditoria, bloqueios, contribuições, e-mail e SMS. |
| Frontend | Novos `PortalAuth.jsx`, `PasswordChange.jsx`, `ui/ConfirmDialog.jsx`, `lib/format.js` e `public/logo-header.png`. Atualizados App, estilos, agenda, contribuição, telas de perfil e componentes de gestão, API client, Vite e documentação. Removidos `admin/Login.jsx` e `member/MemberAuth.jsx`, absorvidos pelo formulário compartilhado. |
| Qualidade | Novos `playwright.config.ts`, `e2e/*.ts`, `scripts/e2e-api.mjs`, `eslint.config.mjs`, `tsconfig.audit.json` e `backend/.env.unit`. Atualizados testes de integração e unitários, scripts npm e launcher de desenvolvimento. |
| Dependências | Express 5.3, Nodemailer 10.6, Vite 8.4 e ESLint 10.16. Adicionados Playwright, axe, SMTP isolado e TypeScript como ferramentas de teste e validação. Node watch substituiu Nodemon. Lockfiles atualizados. |

## Evidências de execução

- [Execução final](.local/auditoria/testes-finais.log) · [Relatório Playwright](playwright-report/index.html) · [Resultados Playwright em JSON](.local/auditoria/playwright.json). Cada teste de navegador anexa observações de rede e console ao relatório.
- [Resumo do console e da rede dos 23 testes de navegador](.local/auditoria/rede-console.json) · [Regressão no Vite de desenvolvimento](.local/auditoria/regressao-dev.log).
- [Build de produção](.local/auditoria/build.log) · [Lint](.local/auditoria/lint.log) · [Tipagem do Playwright](.local/auditoria/tipagem.log). O projeto React/Express usa JavaScript e foi verificado pelo lint e por execução.
- [Recriação da base E2E](.local/auditoria/recriacao-e2e.log) · [Persistência após reinicialização](.local/auditoria/persistencia.json) · [Tempos das operações de leitura](.local/auditoria/desempenho.json).
- [Auditoria de dependências](.local/auditoria/dependencias.json).
- Os comandos de validação e as contas fictícias estão no [README](README.md). Requisitos das ferramentas e da renderização foram conferidos na documentação do [Playwright](https://playwright.dev/docs/test-webserver) e do [Vite](https://vite.dev/guide/).

## Critérios de conclusão local

- [x] Frontend e API em execução, com saúde confirmada por meio do proxy do frontend.
- [x] MariaDB disponível, migrations aplicadas a bases vazias e seeds verificados.
- [x] Fluxos principais e permissões validados, incluindo expiração da sessão e isolamento dos dados.
- [x] Falhas críticas encontradas tratadas e ausência de erros inesperados nos cenários aprovados.
- [x] Persistência conferida após reinicialização e restauração testada antes de recriar as bases descartáveis.
- [x] Site e portais verificados nas sete larguras, com build de produção concluído.
- [x] Comandos, decisões, riscos, limitações e evidências documentados.

