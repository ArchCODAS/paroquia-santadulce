# 02 — Stack tecnológica: o que realmente usamos

Análise em 4 de dezembro de 2026. Evidências: [raiz](../../package.json), [frontend](../../frontend/package.json), [backend](../../backend/package.json) e `npm ls --depth=0` nos três diretórios. Versão declarada com `^` é uma faixa; instalada é a resolução local constatada nesta análise. Não atribua a intenção original de uma escolha ao autor: as justificativas abaixo são interpretações técnicas.

## Explicação em três níveis

**Para o pároco:** “O site tem uma parte que as pessoas veem, uma parte que verifica as solicitações e um arquivo organizado de informações. Essa separação permite que a secretaria atualize conteúdos sem programar.”

**Para você:** React monta a interface; o navegador chama uma API Express por HTTP; regras e permissões ficam no servidor; Prisma traduz operações em consultas a um banco compatível com MySQL. Node executa o servidor. Vite prepara os arquivos que serão publicados. npm instala versões registradas nos lockfiles.

**Para um desenvolvedor:** “É uma SPA React 19 em JavaScript/JSX, com roteamento próprio por History API, API Express 5 em módulos ES e Prisma 5/MySQL. TypeScript cobre testes E2E e configuração, não o código completo da aplicação. Há carregamento lazy de áreas do portal e testes node:test e Playwright.”

## Inventário principal

| Tecnologia | Declarada → instalada observada | Finalidade e evidência | Benefício; limite; alternativa |
| --- | --- | --- | --- |
| JavaScript / JSX | ES modules; sem versão única da linguagem | React em `frontend/src`; API em `backend/src` | Uma linguagem nos dois lados; tipos não verificados integralmente em compilação; TypeScript seria alternativa de evolução |
| HTML / CSS | Padrões web; arquivos `.css` próprios | Estrutura renderizada pelo React e identidade visual | Controle visual sem framework extra; manutenção de CSS exige disciplina; CSS Modules/Tailwind seriam alternativas, não utilizados |
| TypeScript | `^7.0.2` → `7.0.2` | `e2e/*.ts`, `playwright.config.ts`, `tsconfig.audit.json` | Testes tipados; não implica app inteiramente tipada |
| Node.js | `>=24` → `24.22.1` | Runtime da API, testes e scripts | Mesmo ecossistema; tarefas CPU intensivas afetam processo; Python/PHP/.NET são alternativas, não stack atual |
| npm | Sem faixa própria → `11.19.1` | Três manifests e lockfiles | Instalação reproduzível com `npm ci`; atualização precisa testes |
| React / React DOM | `^19.2.8` → `19.2.8` | `frontend/src/App.jsx`, componentes | Componentes e estado reutilizáveis; exige JavaScript no cliente; Vue/Svelte seriam alternativas |
| Vite | `^8.4.0` → `8.4.0` | `frontend/vite.config.js` | Desenvolvimento e bundle; servidor de desenvolvimento não é estratégia final de produção |
| Plugin React Vite | `^6.0.4` → `6.0.5` | Configuração Vite | Integra transformação React e atualização de desenvolvimento |
| Express | `^5.3.0` → `5.3.0` | `backend/server.js` | Rotas e middlewares simples; disciplina arquitetural depende da equipe; Fastify/NestJS seriam alternativas |
| Prisma e Prisma Client | `^5.13.0` → `5.22.0` | `backend/prisma/schema.prisma`, `backend/src/db.js` | Modelo relacional, queries e migrations; não elimina necessidade de índices/transações; SQL direto/Drizzle seriam alternativas |
| MariaDB / protocolo MySQL | MariaDB `13.0.2` consta em OPERATIONS; runtime do banco não foi consultado nesta frente | Provider Prisma `mysql`; script `scripts/local-db.ps1` | Persistência relacional; requer operação e backups; PostgreSQL exigiria adaptação, não troca de URL simples |
| bcryptjs | `^3.0.3` → `3.0.3` | Hash de senhas no backend | Hash adaptativo; não é criptografia reversível; Argon2 seria alternativa |
| jsonwebtoken | `^9.0.2` → `9.0.3` | Autenticação JWT | Token assinado; exige armazenamento e revogação corretos; sessão opaca seria alternativa |
| cors | `^2.8.5` → `2.8.6` | `backend/server.js` | Lista de origens; não substitui autorização |
| Nodemailer | `^10.6.2` → `10.6.2` | `backend/src/services/mailer.js` | SMTP; entrega depende de serviço externo e configuração |
| Sharp | `^0.35.6` → `0.35.6` | Upload CMS em `routes/publications.js` | Revalida imagem, redimensiona e converte WebP; consome CPU/memória |
| node:test | Integrado ao Node | `backend/test/*.test.js` | Sem framework adicional; testes só demonstram os cenários cobertos |
| Playwright Test | `^1.65.1` → `1.65.1` | `e2e`, `playwright.config.ts` | Navegador real; integrações precisam banco isolado |
| axe-core/Playwright | `^4.14.1` → `4.14.1` | Verificações de acessibilidade E2E | Detecta parte dos problemas; não certifica WCAG nem substitui leitor de tela |
| ESLint | `^10.16.0` → `10.16.0` | Configs raiz/frontend | Regras estáticas; não prova correção funcional |
| smtp-server | `^3.21.8` → `3.21.8` | Ambiente E2E | Recebe mensagens fictícias; não é o serviço de e-mail de produção |
| PowerShell | 7 recomendado, versão não medida aqui | `scripts/local-db.ps1` | Isolamento local Windows; não define infraestrutura de produção |

Dependências auxiliares: `@types/node`, `@types/react`, `@types/react-dom`, `globals`, `@eslint/js`, plugins de hooks e refresh do React. São apoio de desenvolvimento, não módulos de negócio. Consulte os lockfiles para transitivas; não faz sentido memorizar todas.

## O que não consta na implementação atual

Não foi encontrada dependência de Next.js, React Router, Tailwind, Shadcn/UI, Tiptap, Lexical, Redis, gateway bancário ou WordPress. Referências conceituais pedidas no histórico não são bibliotecas instaladas. O editor de publicações é próprio, baseado em blocos e formatação controlada. Não diga “usamos Tiptap” porque ele foi uma sugestão anterior.

## Tecnologia por tecnologia, em linguagem oral

- **React:** pároco: “Organiza as telas reutilizando partes.” Você: “Um estado muda e o componente renderiza a informação atual.” Desenvolvedor: “Hooks, componentes funcionais, lazy/Suspense e boundary; navegação baseada em History API.”
- **Express/Node:** pároco: “Confere o que pode ser salvo.” Você: “Recebe a requisição, verifica quem está pedindo e executa a regra.” Desenvolvedor: “Routers Express montados sob `/api`, middleware de auth e tratamento central de exceções.”
- **Prisma/MariaDB:** pároco: “Guarda a agenda e os cadastros mesmo quando fechamos o site.” Você: “Modelos relacionados evitam repetir uma comunidade em cada evento.” Desenvolvedor: “Provider MySQL, migrations SQL versionadas, constraints e transações nos fluxos críticos.”
- **Vite/npm:** pároco: “Preparam a versão que será colocada no ar.” Você: “Instalamos dependências e geramos o build.” Desenvolvedor: “npm ci reproduz lockfiles; Vite empacota módulos e divide imports lazy.”
- **Testes:** pároco: “Ensaiamos ações e erros antes de disponibilizar.” Você: “Unitários verificam regras, integração verifica API e banco, E2E percorre telas.” Desenvolvedor: “node:test, Playwright e axe, com bases e provedores fictícios dedicados.”

## Perguntas de escolha tecnológica

**Por que essas tecnologias?** “Elas permitem interface interativa, regras centralizadas e banco relacional. É uma justificativa técnica possível; não tenho registro de todas as motivações originais.”

**Por que não WordPress?** “WordPress poderia resolver conteúdo institucional. Aqui há regras próprias de fiel, contribuições, comunidades e permissões. O sistema próprio oferece controle, mas aumenta nossa responsabilidade de manutenção. Não significa que WordPress seja inseguro ou inadequado por natureza.”

**Por que não PHP/outra linguagem?** “PHP também seria viável. A implementação atual usa JavaScript no cliente e servidor. O que precisa ser avaliado é a qualidade da solução, os testes e a manutenção, não superioridade absoluta da linguagem.”

**São gratuitas e profissionais?** “As ferramentas centrais têm distribuição aberta e uso profissional. Isso não torna hospedagem, domínio, suporte e serviços de mensagens gratuitos. Termos de textos e imagens são uma questão separada das licenças de software.”

**Outro desenvolvedor consegue manter?** “A stack é conhecida e há scripts, migrations, testes e documentação. A transferência ainda precisa incluir acesso institucional, ambiente, responsáveis e treinamento.”

**Há dependência externa?** “Há integração de liturgia, entrega de e-mail/SMS e mapas/imagens externas quando utilizados. A aplicação principal e seus dados são próprios; disponibilidade externa não está sob nosso controle.”
