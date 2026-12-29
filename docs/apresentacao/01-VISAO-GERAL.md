# Visão geral e como apresentar com transparência

## Abertura de aproximadamente um minuto

“Padre, este projeto reúne num só lugar as informações da paróquia e ferramentas para organizar o trabalho da secretaria. O fiel pode consultar comunidades, celebrações, notícias e a liturgia diária. A secretaria pode atualizar comunidades, cadastrar eventos e publicar notícias sem pedir uma alteração no código a cada vez. Há também uma área do fiel para seus dados e histórico de contribuições. Nesse ponto é importante distinguir: o sistema registra a contribuição e informa a chave Pix, mas a confirmação do recebimento continua sendo feita pela secretaria. Hoje vou mostrar o funcionamento em ambiente de demonstração e também explicar o que ainda precisamos definir antes de abrir o serviço aos fiéis, como hospedagem, responsáveis, privacidade e operação dos backups. A proposta é apoiar a comunicação e a organização da paróquia, preservando suas decisões pastorais.”

## Três níveis

**Para o pároco:** um canal de informação e uma ferramenta de trabalho. “Uma informação cadastrada pela secretaria pode aparecer na agenda e na comunidade correspondente.”

**Para você:** o React monta as telas; elas consultam uma API Express; a API valida permissões e entradas e usa Prisma para ler ou gravar no banco. O navegador não recebe uma senha de conexão ao banco. “A tela faz o pedido, o servidor verifica e o banco guarda.”

**Para um desenvolvedor:** SPA React com navegação própria pela History API, backend Express modular, Prisma com provider MySQL e ambiente local MariaDB. JWT Bearer com verificação de estado da conta no banco, módulos públicos e administrativos separados por autorização. “É uma aplicação integrada com API e banco relacional, não um conjunto de páginas estáticas.”

Evidências: [App](../../frontend/src/App.jsx), [servidor](../../backend/server.js), [schema](../../backend/prisma/schema.prisma).

## Usuários e valor

| Pessoa | Necessidade | Implementação relevante |
|---|---|---|
| Visitante | Encontrar informações sem cadastro | Agenda, comunidades, notícias e liturgia públicas |
| Fiel cadastrado | Consultar seus dados e contribuições | Portal do fiel, perfil, exportação e exclusão de conta |
| Secretaria | Atualizar informação e conferir registros | Agenda, comunidades, publicações, consulta de membros e conciliação |
| Administrador | Controlar acessos e rastreabilidade | Gestão de contas administrativas e consulta de auditoria |

Um site institucional convencional pode ter páginas e contato. Aqui há persistência, regras de visibilidade, relacionamentos e operações autenticadas. Isso amplia o valor e também a responsabilidade de manutenção. Não é um ERP completo, sistema sacramental ou contabilidade.

## O que pode e o que não pode ser prometido

Há implementação de agenda, comunidades, CMS, liturgia, contas e contribuições. Não há módulo de intenções de missa, geração de séries recorrentes, integração bancária automática ou autenticação em dois fatores. Horários habituais não são ocorrências confirmadas. Consulta de membros não é um cadastro administrativo completo com todas as operações CRUD. Conteúdo institucional fixo ainda depende de código/configuração.

Não há evidência de domínio contratado, preço mensal fechado, SLA, certificação jurídica ou capacidade de usuários simultâneos garantida. Esses pontos devem ser tratados como decisões pendentes.

## Como explicar o uso de IA

- **Você fez sozinho?** “Usei ferramentas de IA como apoio de desenvolvimento. Prefiro separar o que consigo explicar e validar do que ainda estou estudando.”
- **A IA fez tudo?** “Ela participou da geração, revisão, testes e documentação. Não seria correto esconder essa participação nem dizer que toda sugestão está automaticamente correta.”
- **Você entende tudo?** “Estou estudando a arquitetura e os fluxos. Consigo demonstrar estes pontos; se a pergunta exigir um detalhe que não domino, vou conferir o código.”
- **Qual foi sua participação?** Complete com fatos seus: definição de necessidades, acompanhamento, testes que você realmente executou, decisões que tomou. Este documento não atribui tarefas pessoais a você.
- **Corrige sem IA?** Responda conforme sua capacidade real. “Posso investigar estes módulos; para questões mais complexas vou buscar revisão especializada.”
- **Como verifica qualidade?** “Há testes automatizados e verificações locais, mas também precisamos testar fluxos, configuração de produção e operação.”

IA auxilia prototipagem, geração, depuração, refatoração, análise e documentação. Pode inventar APIs, omitir autorização, criar testes fracos e escrever explicações diferentes do código. Revisão humana, execução, controle de versão e responsabilidade institucional continuam necessários.

## Quando você não souber

Use três passos: reconhecer, delimitar impacto, indicar verificação. “Não confirmei esse comportamento em produção. No ambiente local há esta implementação. Vou validar a configuração e retornar com evidência antes de prometer.”

Se ocorrer falha ao vivo: “Este fluxo apresentou um erro. Vou registrar e usar o roteiro alternativo, sem alterar dados reais para tentar resolver durante a apresentação.”
