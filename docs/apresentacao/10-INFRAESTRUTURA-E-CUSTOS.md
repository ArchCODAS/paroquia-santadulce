# 10 — Infraestrutura, custos e continuidade

## O que posso afirmar em três níveis

**Pároco:** “Hoje temos uma instalação local para desenvolvimento e demonstração. Para disponibilizar continuamente aos fiéis, precisamos definir hospedagem, domínio, responsáveis e rotina de proteção dos dados.”

**Você:** O frontend vira arquivos de build; o backend precisa de um processo Node ativo; o MariaDB precisa de armazenamento persistente. Podem estar no mesmo servidor ou separados. O computador de desenvolvimento só precisa ficar ligado se for ele que estiver servindo a demonstração. Uma hospedagem independente remove essa dependência, mas não foi comprovada uma contratação neste repositório.

**Desenvolvedor:** “Há execução local Windows com MariaDB isolado em loopback, scripts de preparação e três schemas dedicados. Produção tem instruções de TLS, proxy, origens e serviço de arquivos; não encontrei pipeline CI, manifest de container ou contrato de infraestrutura versionado. A configuração final precisa ser validada no destino.”

## Evidências e distinções

| Item | Implementado/documentado | O que ainda não está comprovado |
| --- | --- | --- |
| Frontend local | Vite em 5173 por padrão | Hospedagem pública contratada |
| Backend local | Node/Express; 3000 por padrão; `/api/health` consulta `SELECT 1` | URL e disponibilidade de produção |
| Banco local | `scripts/local-db.ps1`, dados em `.local/mariadb/data`, porta 33307 em loopback | Banco hospedado, SLA e política operacional real |
| Ambiente E2E | API 33080, frontend 33081, SMTP/SMS fictícios e DB dedicado | Equivalência completa com produção |
| Build | `npm run build`; Vite gera `frontend/dist` | Publicação automatizada efetiva |
| HTML público | Express `siteRoutes` opcional com `PUBLIC_SITE_ORIGIN` | Configuração correta do host estático/proxy final |
| HTTPS | Exigências em origens/integrações e instruções TLS | Certificado, renovação e HSTS implantados |
| Monitoramento | Script `backend/scripts/monitor.js` e health HTTP | Agendamento ativo, alertas e atendimento de incidentes |
| Backup | Script `backend/scripts/backup.js`, instruções e restauração local histórica | Rotina externa ativa, cópia criptografada e recuperação do ambiente final |
| Git | Repositório `.git` e arquivos de dependências versionados | Acesso institucional, titularidade e regras de entrega |
| CI/CD | Comandos locais de testes/build | Não foi encontrado `.github` com workflows nesta cópia |

Fontes: [README](../../README.md), [OPERATIONS](../../backend/OPERATIONS.md), [dev.mjs](../../scripts/dev.mjs), [banco local](../../scripts/local-db.ps1), [server.js](../../backend/server.js), [site.js](../../backend/src/routes/site.js), [Playwright](../../playwright.config.ts). Não se imprimiram arquivos de ambiente privados.

## Como seria uma publicação técnica

Esta sequência é explicação, não execução de deploy:

1. Definir domínio e contas institucionais responsáveis; DNS aponta o nome para o serviço.
2. Provisionar runtime Node compatível e banco MySQL/MariaDB persistente, acessível apenas pelos serviços autorizados.
3. Configurar segredos no servidor, SMTP/SMS e chave Pix institucional conferida. Nunca copiar fixtures de teste para produção.
4. Fazer backup e validar restauração; aplicar migrations versionadas com usuário apropriado.
5. Gerar build reproduzível e servir HTML/assets; encaminhar `/api` à API. Configurar fallback das rotas da SPA sem esconder os status 404.
6. Configurar HTTPS, renovação, cabeçalhos, origens CORS e IPs de proxy confiáveis. Variáveis `VITE_` estão no bundle e não podem conter segredo.
7. Validar jornadas, métricas, alertas, canais externos e recuperação antes de abrir ao público.

DNS relaciona um nome a um endereço; TLS protege o trânsito entre navegador e serviço; HTTPS não corrige sozinho erros de autorização. Build é compilação/empacotamento; deploy é disponibilizar os artefatos num ambiente operado. São etapas distintas.

## Backup e recuperação: o que o código faz

O script usa utilitário MySQL/MariaDB dump com `--single-transaction`, rotinas e eventos. Grava primeiro `.partial`, verifica sucesso e tamanho e só então renomeia para `.sql`. Não envia por conta própria a cópia a uma nuvem nem prova que haverá alguém monitorando. Banco persistente não é sinônimo de backup.

`OPERATIONS.md` orienta execução diária, armazenamento externo criptografado, pelo menos 30 cópias e ensaio mensal. Essas são orientações operacionais, não evidência de agendador instalado. O relatório histórico registra restauração isolada; não foi repetida nesta análise de estudo. Se a instalação local sofrer perda de disco, cópia apenas no mesmo disco não protege.

**Fala:** “Existe ferramenta de backup e um procedimento de restauração. Antes da produção precisamos automatizar, guardar fora do servidor e testar periodicamente; não vou afirmar que essa rotina já está contratada ou ativa.”

## Custos: sem valores inventados

Não há nesta análise evidência de preço contratado, mensalidade, domínio registrado, SLA, capacidade comprada ou orçamento aprovado. Não informar que o site é inteiramente gratuito.

| Categoria | O que precisa ser orçado/decidido |
| --- | --- |
| Domínio | Registro/renovação e titularidade institucional |
| Hospedagem | CPU, RAM, armazenamento persistente, tráfego e operação Node/banco |
| Backup | Armazenamento externo, retenção, criptografia e recuperação |
| Mensagens | SMTP, entregabilidade e eventual cobrança de SMS |
| Manutenção | Atualizações, correções, suporte e responsável de plantão |
| Conteúdo | Direitos de imagens e textos litúrgicos; API pública não garante licença nem SLA |
| Pix | O sistema não é gateway; eventual tarifa depende da instituição financeira e conta, não comprovada aqui |

Não foi feita cotação de serviços nesta tarefa. Caso alguém peça um preço: “Posso apresentar opções após definir volume, suporte e disponibilidade esperados; ainda não há custo aprovado que eu possa garantir.”

## Perguntas frequentes

- **Precisa ficar ligado 24 horas?** O servidor que atende precisa estar disponível. Não necessariamente o computador do desenvolvedor.
- **É possível domínio próprio?** A configuração aceita origem pública; domínio/DNS/TLS precisam contratação e validação.
- **O que acontece se a hospedagem cair?** O site pode ficar indisponível. Backup restaura dados; monitoramento detecta falha; nenhum dos dois garante disponibilidade sozinho.
- **Pode mudar de hospedagem?** Código, build, banco e configuração podem ser transferidos; exige migração testada e cuidado com imagens e segredos.
- **Já há alta disponibilidade?** Não foi identificada configuração de múltiplas instâncias/failover. Não afirmar isso.
- **Quantos usuários suporta?** A capacidade de produção não foi medida. O ensaio histórico local não equivale ao número de fiéis simultâneos na hospedagem final.
- **Como outro profissional assume?** Entregar repositório institucional, instruções, inventário de variáveis sem valores, acesso seguro, contratos e procedimento de recuperação. Combinar prazo de suporte e responsabilidade.

## Desempenho observado e limites

Na inspeção de artefatos já existentes em `frontend/dist/assets`, o JS principal tinha 259.078 bytes e o chunk do dashboard 101.785 bytes; são tamanhos brutos no disco, não transferência gzip nem medição de velocidade. Essa pasta pode refletir build anterior; não foi gerada novamente nesta frente. Não tratar tamanho do bundle como Core Web Vitals.

Há imports lazy, imagem CMS limitada e convertida a WebP, consultas paginadas em publicações/contribuições/comunidades administrativas e cache em memória de liturgia. Há também pontos de crescimento: agenda administrativa carrega todos os eventos; pesquisa de membros limita a 100 resultados; sitemap de publicações toma até 45.000; blobs de mídia ampliam o banco e seus backups. Rate limit e cache em memória precisam avaliação antes de múltiplas réplicas. Não houve teste de carga novo nesta tarefa.
