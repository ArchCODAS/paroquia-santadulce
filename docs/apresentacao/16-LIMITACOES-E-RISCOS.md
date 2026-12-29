# 16 — Limitações, riscos e maturidade sem promessas indevidas

Data da análise: 4 de dezembro de 2026. Demonstração prevista pelo pedido: 5 de dezembro de 2026. Esta frente fez inspeção de código, documentação e checagens locais sem alterar código-fonte ou banco. Não é certificação de segurança, conformidade jurídica ou prontidão de produção.

## Validação executada agora

| Verificação | Resultado | Limite da evidência |
| --- | --- | --- |
| `npm run test:unit --prefix backend` | 30 testes aprovados, 0 falhas, 0 ignorados; exit 0 | Regras e HTTP controlado; não demonstra persistência/banco nem jornadas completas |
| `npm run lint` | Aprovado, exit 0 | Frontend + backend/scripts; não prova ausência de bugs |
| `npm run typecheck` | Aprovado, exit 0 | Inclui apenas `playwright.config.ts` e `e2e/**/*.ts`; app JS não está coberta pela tipagem |
| `npm ls --depth=0` em raiz/frontend/backend | Instalações enumeradas sem erro | Não é auditoria atual de vulnerabilidades |
| Build, E2E, integração com DB, restauração, carga e navegador | Não executados nesta frente | Relatórios anteriores são históricos; usar resultado novo somente se identificado separadamente pelo coordenador |

Os 30 testes cobrem validação de comunidades, localização privada, IP/proxy e limites, valores e estados financeiros, CORS, JSON, datas de agenda/Bahia, normalização e cache de liturgia, falhas de provedor e publicação editorial. Dados de liturgia são fixtures de teste, não textos religiosos novos para produção. O provedor é substituído em testes; não houve rajada à API externa.

## Consolidação de evidências — 5 de dezembro de 2026

- Nova execução de `npm run test:unit --prefix backend`: **30 aprovados, 0 falhas, 0 ignorados**, exit 0. Não somar a rodada anterior como se fossem 60 cenários distintos.
- `npm run lint` e `npm run typecheck` repetidos em 05/12: **aprovados, exit 0**. A cobertura de tipagem continua restrita aos arquivos de testes/configuração descritos acima.
- Documentação: **20 arquivos**, **30 perguntas do pároco**, **50 perguntas técnicas**; checagem automatizada de links locais não encontrou destinos inexistentes.
- Navegação em Chromium realizada em 04/12: sete rotas principais com resposta 200, H1 e sem overflow na viewport padrão; ver escopo em [checklist](19-CHECKLIST.md). Não houve login nem CRUD nesse ensaio.
- Build na retomada: uma tentativa encontrou `EPERM` ao preparar `frontend/dist/icons.svg`, durante execuções sobrepostas iniciadas nesta análise. Outra terminou com exit 0. Isso é incidente de execução, não evidência suficiente de defeito no código; a verificação isolada é registrada abaixo.
- **Reteste isolado de `npm run build`: aprovado, exit 0**, 71 módulos transformados. Bundle JS principal: 259,07 kB (79,91 kB gzip), além dos chunks sob demanda. Tamanho de bundle não mede latência percebida ou capacidade simultânea.
- A documentação V2 e o repositório Dancrf foram consultados novamente. Não foi feito pagamento, envio externo de mensagem, reset de banco ou alteração de fonte.

## Não repetir conclusões históricas desatualizadas

[AUDITORIA_RIGOROSA](../../AUDITORIA_RIGOROSA.md) registra 61 casos em uma etapa anterior, antes de parte das expansões. Não some esses testes aos 30 atuais como se fossem uma execução única. O mesmo relatório diz que não havia uploads: isso não descreve o CMS atual, que tem upload validado com Sharp e persistência `PublicationMedia`. Consulte [PUBLICACOES](../../PUBLICACOES.md), testes e código atual.

Não afirmar que toda a implementação atual foi testada em três navegadores por causa de uma rodada antiga de outras telas. O botão “Imprimir” da Liturgia foi removido a pedido; isso não é defeito nem funcionalidade pendente. A impressão via navegador continua assunto distinto.

## Maturidade por módulo

“Candidato à demonstração” significa implementação encontrada; a sessão de demonstração precisa ensaio com contas e dados fictícios. Mais de uma categoria pode se aplicar.

| Módulo | Classificação e evidência | O que validar antes de apresentar |
| --- | --- | --- |
| Portal público e navegação | Funcional; candidato à demonstração | Saúde do ambiente, links, imagens e resolução do projetor |
| Agenda lista/calendário | Funcional; necessita testes adicionais do estado atual | Comunidade/local de teste, publicação, horário e filtros |
| Comunidades | Funcional; necessita testes adicionais | Visibilidade e vínculos; não prometer upload igual ao CMS |
| Fiel e autenticação | Funcional; canais reais precisam validação | Login confirmado; cadastro/recuperação dependem de SMTP/SMS |
| Secretaria/admin | Funcional; papéis diferentes implementados | Usar conta do perfil certo; tela escondida não é a proteção |
| Contribuições/Pix | Funcional como registro e conciliação manual | Chave exclusivamente fictícia; não pagar; sem confirmação bancária automática |
| Liturgia | Funcional; depende da fonte e direitos | Disponibilidade e data; não prometer cache persistente ou conteúdo oficial CNBB |
| Publicações/CMS | Funcional; necessidade de ensaio completo atual | Rascunho, preview protegido, publicação, imagem autorizada e expiração |
| Intenções de missa | Não localizada como módulo persistente/rotas nesta arquitetura | Não incluir solicitação/confirmação no roteiro sem evidência adicional |
| Recorrência de eventos | Não identificada como série implementada | Horários habituais não geram automaticamente eventos confirmados |
| Infraestrutura de produção | Necessita testes adicionais; não recomendada para liberação sem checklist operacional | TLS, canais, backup, retenção, permissões, monitoramento e entrega |

## Riscos classificados

As gravidades abaixo são prioridades de revisão, não CVSS nem vulnerabilidades exploradas. “Potencial” indica ausência de validação suficiente; não confundir com invasão confirmada.

| ID | Gravidade / natureza | Evidência e impacto | Recomendação / situação |
| --- | --- | --- | --- |
| AP-01 | Alta / operacional potencial | Há scripts de backup, mas rotina externa/recuperação de produção não comprovadas | Formalizar agenda, cópia externa e ensaio; pendente institucional |
| AP-02 | Alta / segurança potencial | Sessão acessível a JS em `App.jsx`; XSS na origem poderia expor token | Manter renderização segura/CSP; avaliar cookie HttpOnly e desenho de sessão; não houve teste de exploração |
| AP-03 | Alta / jurídico-operacional | Flag/atribuição de texto integral em `services/liturgy.js` não provam licença dos textos | Confirmar direitos por escrito antes de divulgação; distinguir uso de teste e publicação |
| AP-04 | Alta / interpretação financeira | Pix e registro interno não consultam banco nem confirmam liquidação | Explicar conciliação manual, conferir conta destinatária e não anunciar comprovante bancário |
| AP-05 | Média / escala potencial | Cache liturgia e limites em memória por processo | Reinício perde cache; réplicas não compartilham limites; planejar armazenamento comum se necessário |
| AP-06 | Média / integridade potencial | `readExpectedRevision` aceita revisão ausente na agenda/comunidades | Clientes da UI enviam revisão; avaliar contrato obrigatório antes de novos clientes; compatibilidade atual documentada |
| AP-07 | Média / desempenho potencial | `/admin/agenda` busca todos os eventos; membros `take:100` | Paginar conforme volume e medir carga representativa |
| AP-08 | Média / operação potencial | Mensagens reais e host final não ensaiados nesta frente | Ensaiar SMTP/SMS, DNS/TLS e alertas em pré-produção |
| AP-09 | Média / qualidade de evidência | Typecheck restrito a E2E, histórico de testes não equivale à versão atual | Dizer precisamente o que foi testado; considerar expansão gradual de tipos |
| AP-10 | Média / privacidade institucional | Dados cadastrais/religiosos e financeiros exigem responsabilidade e retenção | Aprovação institucional/jurídica de finalidade, bases legais, direitos e responsáveis |
| AP-11 | Baixa / operação | Roteamento SPA e SEO dependem de configuração do host | Ensaiar link direto, 404, sitemap e noindex no host real |
| AP-12 | Média / capacidade potencial | Imagens CMS binárias armazenadas no banco | Medir crescimento, backup e leitura; sem afirmar que há CDN/object storage |

Não foi confirmada uma vulnerabilidade crítica nova nesta frente. Também não foi feita análise exaustiva de todos os possíveis ataques. Os riscos não foram corrigidos porque a tarefa exige análise sem alterações de código.

## Limites que merecem resposta direta

- **Segurança:** existem controles e testes; não existe promessa de invulnerabilidade. MFA da equipe não foi identificada. Não vender ocultação do menu Secretaria como segurança.
- **Atualização:** publicações agendadas são elegíveis por consulta e horário; não há evidência de push instantâneo para toda aba já aberta.
- **Fuso:** agenda usa `America/Sao_Paulo`; liturgia e limites de publicação usam `America/Bahia` por helpers próprios. Hoje offsets coincidem, mas são identificadores distintos; não diga que todo o código usa exclusivamente Bahia.
- **API litúrgica:** serviço de terceiro, com cache só em memória e fallback da mesma data. Não serve liturgia de ontem como hoje. Limite de consulta local é ±366 dias.
- **SEO:** metadados e sitemap existem; renderização do corpo é cliente. Indexação não foi garantida por teste local.
- **Escala:** não há capacidade de usuários simultâneos de produção comprovada. Relatório local anterior é ensaio com dados e condições limitados.
- **LGPD:** mecanismos técnicos não substituem avaliação e governança institucional.
- **IA:** o histórico comprova assistência; não atribuir ao apresentador tarefas ou domínio que ele não confirmou.

## Para a apresentação: o que pode interromper a demonstração

1. Banco/API/frontend parados: testar health antes, sem preparar/resetar banco na frente do público.
2. Conta não confirmada/canal externo indisponível: usar conta fictícia previamente ensaiada e perfil adequado.
3. API litúrgica indisponível: explicar dependência e mostrar tratamento de erro; manter captura datada como alternativa, sem chamá-la de conteúdo ao vivo.
4. Demora de projeção/rede: abrir previamente páginas, ter roteiro curto e capturas locais sanitizadas.
5. Dados pessoais ou financeiros reais: trabalhar numa base exclusiva fictícia, não projetar ambiente privado, terminal com `.env` ou painel de credenciais.
6. Upload de imagem sem autorização: usar somente imagem de teste permitida e identificar o caráter demonstrativo.

## Antes de liberar para produção

Definir titularidade, manutenção e atendimento; confirmar direitos litúrgicos e das imagens; validar políticas de dados; revisar infraestrutura/segredos/TLS; validar chave bancária por canal institucional; configurar backup externo e teste de restauração; testar canais reais; medir desempenho representativo; repetir regressão e acessibilidade no build e host finais. Aprovação para demonstração não substitui essas decisões.

## Como reconhecer uma limitação oralmente

**Pároco:** “Essa parte já está desenvolvida, mas a operação definitiva depende de uma decisão da paróquia e de um teste no ambiente que ficará no ar.”

**Você:** “Consigo explicar o fluxo no código; o que ainda não medi é a capacidade na hospedagem final. Vou separar essa medição da demonstração.”

**Desenvolvedor:** “O cache atual é local ao processo e há deduplicação por data. Não o apresento como cache distribuído ou durável. A evolução depende do perfil real de carga.”

Quando não souber: “Não tenho evidência suficiente para garantir isso agora. Sei onde está a implementação e posso verificar o caso antes de assumir esse compromisso.”
