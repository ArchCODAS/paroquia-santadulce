# Glossário personalizado

Cada linha distingue a explicação simples, a precisão técnica, o uso real e uma frase oral. Conceitos sem implantação confirmada são identificados; conhecer o termo não significa que o sistema o implemente.

| Termo | Explicação simples | Definição técnica | Exemplo/estado no projeto | Resposta oral |
|---|---|---|---|---|
| Frontend | Parte visível do sistema | Código executado pelo navegador para apresentar estado e interações | React em frontend/src/App.jsx | É a parte com que o fiel interage. |
| Backend | Parte que verifica e processa pedidos | Servidor HTTP que aplica autorização, validação e persistência | backend/server.js e src/routes | A tela pede; o servidor confere. |
| API | Canal de comunicação entre programas | Contrato de requisições e respostas | Rotas /api/agenda e /api/publications | As telas conversam com o servidor por essa interface. |
| REST | Estilo de organizar uma API por recursos | Convenções de recursos, verbos HTTP e representações; não certificação aplicada ao projeto | GET e PATCH em rotas administrativas | Usamos recursos e operações HTTP; não precisamos afirmar REST estrito. |
| Endpoint | Um endereço de operação | Combinação de método e caminho na API | POST /api/login | É uma porta específica para um pedido. |
| HTTP | Protocolo de pedidos e respostas web | Métodos, headers, corpos e códigos de status | apiRequest usa fetch | É a forma de transportar o pedido. |
| HTTPS | HTTP protegido durante o transporte | HTTP sobre TLS, com autenticação do servidor por certificado | Exigência de produção; ambiente local usa HTTP | É necessário configurar no ambiente publicado. |
| JSON | Formato de dados estruturados | Objetos, arrays e valores textuais serializados | express.json e respostas da API | É o formato em que tela e servidor trocam dados. |
| Framework | Estrutura de apoio ao desenvolvimento | Conjunto de convenções e ferramentas para aplicações | Express organiza rotas e middleware | Evita começar toda a infraestrutura do zero. |
| Biblioteca | Ferramenta reutilizável | Código chamado para uma responsabilidade específica | React, bcryptjs e Sharp | Usamos ferramentas especializadas. |
| ORM | Ponte entre objetos e tabelas | Mapeamento de modelos e operações para banco relacional | Prisma Client em backend/src/db.js | Facilita acessar o banco sem dispensar conhecimento de SQL. |
| SQL | Linguagem de bancos relacionais | Consulta e manipulação de dados e schema | Migrations e UPDATE parametrizado de Donation | É a linguagem usada para trabalhar com as tabelas. |
| Banco relacional | Informações organizadas e ligadas | Tabelas relacionadas por chaves e restrições | Community e AgendaEvent | A missa aponta para a comunidade cadastrada. |
| Chave primária | Identificador de um registro | Coluna ou composição única que identifica uma linha | User.id e Publication.id | Distingue cada cadastro. |
| Chave estrangeira | Ligação entre registros | Restrição que referencia chave de outra tabela | AgendaEvent.communityId | Impede apontar para um registro inexistente. |
| Índice | Atalho de consulta | Estrutura que acelera padrões de busca com custo de escrita/armazenamento | @@index([published, startsAt]) | Ajuda a localizar eventos com eficiência. |
| Migration | Mudança versionada no banco | Script que evolui o schema de forma rastreável | backend/prisma/migrations | Registra como a estrutura do banco evoluiu. |
| Transação | Grupo de operações que deve ficar consistente | Unidade com commit ou rollback e nível de isolamento | Confirmação de contribuição e AuditLog | A alteração e seu registro são coordenados. |
| Hash | Representação para comparação sem guardar o original | Função unidirecional; senhas exigem algoritmo adaptativo e salt | bcrypt.hash(senha, 12) | Não guardamos a senha original. |
| Criptografia | Proteção reversível por chave | Transformação cifrada recuperável por chave autorizada | TLS é transporte cifrado; senha usa hash | Hash de senha não é criptografia reversível. |
| JWT | Token assinado de autenticação | Representação com claims, assinatura, emissor, audiência e expiração | HS256, 15 minutos, createToken | É uma credencial temporária que o servidor verifica. |
| Cookie | Dado que navegador pode enviar automaticamente | Armazenamento associado a domínio e regras de envio | Login atual não usa cookie de autenticação; escolha de cookies está em localStorage | O nome da tela de cookies não significa sessão HttpOnly. |
| Session / sessão | Período de acesso autenticado | Estado de autenticação vinculado a uma credencial | JWT + User.sessionVersion | Sair invalida a versão de sessão no servidor. |
| sessionStorage | Armazenamento da aba | Web Storage acessível ao JavaScript da origem | paroquia_session em App.jsx | A sessão fica na aba; XSS ainda é risco. |
| Middleware | Etapa intermediária de uma requisição | Função encadeada antes/depois do handler | authenticateToken, requireRole | Verifica o acesso antes de executar a operação. |
| CORS | Regra de leitura entre origens no navegador | Política HTTP para acesso cross-origin | cors em backend/server.js | Não substitui autenticação nem bloqueia todo cliente externo. |
| CSRF | Pedido indesejado usando credencial automática | Ataque que induz navegador autenticado a enviar ação | Bearer explícito reduz vetor clássico; sem token CSRF identificado | O modelo de autenticação influencia essa proteção. |
| XSS | Execução indevida de script na página | Injeção de conteúdo executável na origem | Conteúdo por blocos e renderização React; CSP no host configurado | Precisamos impedir que conteúdo vire código. |
| Cache | Reutilização temporária de resultado | Armazenamento com chave, validade e regras de atualização | Map de liturgia por data | Evita consultar o provedor toda vez. |
| Webhook | Chamada HTTP entre serviços por evento ou entrega | Integração em que um sistema chama endpoint de outro | Adaptador SMS envia ao webhook configurado; sem webhook bancário | Existe no canal SMS, não na confirmação Pix. |
| DNS | Resolução de nome de domínio | Serviço que associa nomes a destinos de rede | Domínio definitivo ainda não comprovado | Faz o endereço institucional apontar para a hospedagem. |
| Deploy | Colocar uma versão no ambiente de uso | Entrega de build, API, configuração e migrations compatíveis | README e backend/OPERATIONS.md | Publicar exige mais que copiar uma tela. |
| Build | Preparação dos arquivos de distribuição | Transformação e empacotamento dos módulos | Vite gera frontend/dist | É a versão preparada para hospedagem. |
| Git | Histórico de mudanças do código | Versionamento distribuído com commits, branches e diffs | Repositório local com mudanças ainda pendentes | Permite revisar e recuperar versões. |
| GitHub | Hospedagem e colaboração de repositórios | Serviço externo de código, revisões e automação | Não confundir repositório com hospedagem comprovada do site | Guardar código não coloca automaticamente o sistema no ar. |
| CI/CD | Automatizar checagens e entrega | Pipeline de integração e distribuição/deploy | Comandos de teste existem; pipeline operacional precisa ser comprovado | Ter npm test não prova deploy automatizado. |
| SEO | Preparação para buscadores e compartilhamento | Metadados, URLs, sitemap e rastreabilidade pública | backend/src/routes/site.js | Ajuda a indexação, sem garantir posição no Google. |
| CMS | Gerenciador de conteúdo | Fluxo editorial persistente com permissões e publicação | Publicações, categorias e editor de blocos | A secretaria escreve notícias sem alterar o código. |
| CRUD | Criar, ler, atualizar e excluir | Conjunto de operações sobre recursos | Publicações; membros administrativo não tem CRUD completo | Precisamos verificar quais dessas operações realmente existem. |
| Responsividade | Adaptação da tela | Layout flexível e regras por viewport | CSS público/administrativo e menu mobile | A organização muda conforme a tela. |
| Rate limiting | Limite de tentativas | Controle por janela, identidade e/ou origem | throttle e auth-request-rate-limit | Reduz abuso, sem garantir proteção contra qualquer ataque. |
| Variável de ambiente | Configuração fora do código | Parâmetro fornecido ao processo/build | DATABASE_URL; VITE_ é público no bundle | Segredo do servidor não pode ir para variável pública do frontend. |
| Backup | Cópia recuperável | Cópia com retenção, armazenamento e processo de restauração | backend/scripts/backup.js | Só vale operacionalmente quando conseguimos restaurar. |
| Escalabilidade | Capacidade de crescer | Ampliação de recursos/arquitetura conforme carga medida | Índices ajudam; cache local e listas limitam evolução | Ainda precisamos medir capacidade no ambiente final. |
| Idempotência | Repetição sem duplicar o efeito | Mesma chave e mesmo conteúdo retornam operação existente | Idempotency-Key em contribuições | Repetir o envio não precisa criar outra contribuição. |
| Slug | Nome legível na URL | Identificador textual normalizado e único | /noticias/:slug e /comunidades/:slug | Dá um endereço compartilhável à publicação. |
| Sandbox / fixture | Ambiente e dados de ensaio | Isolamento e exemplos controlados para testes | E2E com base, SMTP e Pix fictícios | Testamos sem movimentar dinheiro ou dados reais. |
| Autenticação | Identificar a conta | Verificar credencial e estado de sessão | /api/login e authenticateToken | Confirma quem está acessando. |
| Autorização | Decidir o que a conta pode fazer | Controle por papel e propriedade do recurso | staffOnly, adminOnly e filtro member.userId | Estar logado não dá permissão para tudo. |

## Exercício

Explique o cadastro de um evento usando apenas cinco palavras técnicas: frontend, API, autorização, banco e publicação. Depois acrescente validação, relacionamento e transação quando houver pergunta técnica. Consulte [arquitetura](03-ARQUITETURA.md) e [segurança](07-AUTENTICACAO-E-SEGURANCA.md) para evidências detalhadas.

