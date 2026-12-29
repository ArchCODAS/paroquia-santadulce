# 08 — Módulos, regras e exemplos para falar

Base: leitura do código local em 4/12/2026. “Implementado” abaixo significa existência de interface, endpoint e regra correspondente inspecionados; operação no ambiente da apresentação precisa do checklist. Todos os endpoints desta página recebem prefixo `/api`.

## 1. Portal institucional

**Pároco:** “Os fiéis encontram a programação, as comunidades e os comunicados no mesmo endereço.”

**Você:** `App.jsx` compõe as seções. Informações institucionais fixas vêm do código; programação, comunidades e notícias vêm da API. Publicações não exigem editar arquivos.

**Desenvolvedor:** “SPA com composição React, consultas HTTP e módulos lazy. A configuração institucional estática convive com conteúdo relacional dinâmico.”

**Estado:** implementado, dependente de validação final dos textos/contatos reais. Não existe editor universal para todo o site.

## 2. Agenda e celebrações

**Pároco:** “A secretaria pode cadastrar uma missa, indicar onde será celebrada e decidir quando ela aparece ao público.”

**Você:** o formulário reúne título, celebrante, data, horário, tipo, observações, publicação e local. O evento aponta para uma comunidade existente ou guarda nome/endereço de um local externo. Não se copia um evento para cada página.

**Desenvolvedor:** `AgendaEditor` em [AgendaManager.jsx](../../frontend/src/components/admin/AgendaManager.jsx) e `Dashboard.mutate` enviam `POST/PATCH /admin/agenda`. `saveEvent`/`eventData` em [agenda.js](../../backend/src/routes/agenda.js) validam dados, referência da comunidade e revisão. A transação Serializable grava `AgendaEvent` e auditoria. `GET /agenda?month=AAAA-MM&community=slug&kind=MASS` seleciona apenas eventos elegíveis. A homepage usa a mesma agenda, e a comunidade busca apenas eventos de seu vínculo.

**Datas:** `startsAt` é DateTime no banco, transmitido como ISO. [parish-time.js](../../backend/src/parish-time.js) interpreta calendário da agenda em `America/Sao_Paulo`; liturgia e limites editoriais de publicações usam `America/Bahia`. Não afirme que todo o sistema tem um único identificador de fuso. Em dezembro de 2026 ambos correspondem ao mesmo horário local, mas regras históricas não são necessariamente idênticas.

**Publicação e cancelamento:** `cancelled` força `published=false`. Rascunhos ficam na secretaria. Comunidade deve estar ativa e publicada para nova divulgação vinculada. Exclusão de evento existe por `DELETE /admin/agenda/:id`, protegida para equipe autorizada; não é sinônimo de cancelar mantendo histórico.

**Concorrência:** `updatedAt` pode ser enviado como revisão esperada; revisão desatualizada gera 409. Não prometa bloqueio pessimista de edição em tempo real.

**Interface:** lista e calendário mensal, filtros e ações de edição. **Recorrência de eventos não implementada:** horários habituais não geram automaticamente ocorrências. **Estado:** funcional por inspeção; testar antes de demonstrar cadastro/publicação.

**Resposta oral ao fluxo:** “Ao salvar uma celebração, o navegador envia os dados, o servidor valida e o banco registra. Quando o portal consulta a programação, recebe esse mesmo registro, se estiver publicado.”

## 3. Comunidades

**Pároco:** “Cada comunidade tem uma página com suas informações e sua programação, que a secretaria atualiza.”

**Você:** nome e slug identificam a comunidade; endereço, contato, história, fotos e horários são opcionais. O identificador interno liga eventos e publicações, enquanto o slug forma a URL pública.

**Desenvolvedor:** [CommunityManager.jsx](../../frontend/src/components/admin/CommunityManager.jsx), [CommunityEditor.jsx](../../frontend/src/components/admin/CommunityEditor.jsx) usam `GET/POST /admin/communities`, `GET/PATCH /admin/communities/:id`, e `/admin/communities/options`. [communities.js](../../backend/src/routes/communities.js) utiliza `communityData`, imagens e horários relacionados em transações. Há paginação administrativa de 20 itens; `matrixKey` único impede múltiplas matrizes. Status `ACTIVE`, `INACTIVE`, `ARCHIVED` são separados de `published`.

`GET /communities` traz resumos, primeira imagem e próxima celebração; `GET /communities/:slug` traz detalhes e até 30 eventos futuros elegíveis. [Communities.jsx](../../frontend/src/components/Communities.jsx) não apresenta publicamente comunidades inativas/privadas. Desativação com eventos futuros exige confirmação e conserva os vínculos. Restaurar arquivada exige passar por inativa.

**Fotos:** o cadastro de comunidades trabalha com URLs de imagens e texto alternativo; não confundir com o upload binário implementado no CMS. **Mapa:** iframe OpenStreetMap aberto sob demanda quando há coordenadas; “Como chegar” utiliza link cadastrado ou rota Google Maps por coordenadas/endereço. Não há geocodificação automática.

**Horários habituais:** `CommunityMassSchedule` guarda dia, hora, frequência, validade e ativo. São informações recorrentes da rotina, não missas confirmadas da agenda. Não existe gerador automático de eventos dessa tabela.

**Notícias:** `PublicationTeasers` consulta publicações pela comunidade, sem cadastro duplicado. **Limite:** consultas têm limites práticos e não se deve prometer capacidade infinita. **Estado:** funcional por inspeção; confirmar dados institucionais e imagens autorizadas.

**Resposta a “por que relacionamentos?”:** “Se o endereço muda, atualizamos a comunidade; os eventos continuam apontando para ela. Isso reduz inconsistências entre páginas.”

## 4. Liturgia Diária

**Pároco:** “O site consulta diariamente um serviço externo de liturgia; a secretaria não precisa digitar as leituras.”

**Você:** o navegador chama nosso backend, que consulta o provedor para uma data explícita, verifica a resposta e guarda temporariamente o resultado. A página oferece calendário, referências, leitura quando habilitada, fonte ajustável e compartilhamento.

**Desenvolvedor:** `GET /liturgia/hoje` ou `/liturgia/AAAA-MM-DD` usa `createLiturgyService` e `loadDancrfDate`, com validação de data e payload, limite de tamanho e cache Map por data. Datas de ±366 dias, horário `America/Bahia`; `useBahiaToday` agenda virada local e revalida ao voltar à aba. Seleção explícita conserva a data no query string, sem passar automaticamente ao dia seguinte.

**Estado:** integração implementada; disponibilidade e direitos do provedor são dependências externas. Cache não persiste após reinício. O modo de texto integral requer configuração, mas configuração não equivale a licença. A ordem especial de celebrações permanece limitada pela organização em grupos da V2. Não afirmar API oficial da CNBB. Ver [09-INTEGRACOES-EXTERNAS.md](09-INTEGRACOES-EXTERNAS.md).

**Impressão:** botão removido a pedido; permanecem estilos para impressão pelo navegador. Compartilhamento nativo, link e WhatsApp continuam.

## 5. Notícias e avisos / CMS

**Pároco:** “A secretaria escreve, revisa e publica notícias sem depender de um programador. Avisos podem deixar de aparecer quando perdem a validade.”

**Você:** cada publicação possui título, slug, resumo e conteúdo organizado em blocos. Pode ter categoria, fotos, autoria institucional, destaque, comunidade e evento. O banco guarda o conteúdo e relações; a página pública consulta apenas o que pode estar visível naquele instante.

**Desenvolvedor:** [PublicationEditor.jsx](../../frontend/src/components/admin/PublicationEditor.jsx) é um editor próprio por blocos, não Tiptap/Lexical. Tipos aceitos: `paragraph`, `heading`, `quote`, `list`, `orderedList`, `image`, `divider`, `link`. Há convenções de negrito/itálico e links, renderizadas por elementos React em [Publications.jsx](../../frontend/src/components/Publications.jsx), sem HTML arbitrário. `contentData` no [serviço](../../backend/src/services/publications.js) valida lista de tipos, texto, URLs e limites (até 100 blocos e 70 KB de JSON).

**Operações e endpoints:** `GET/POST /admin/publications`, `GET/PATCH/DELETE /admin/publications/:id`, `/admin/publications/options`; categorias em `/admin/publication-categories`; público em `/publications`, `/publications/:slug`, `/publication-categories`. Todas as gravações, revisões e vínculos são verificadas no backend. Equipe `ADMIN` e `SECRETARY` cria/edita/publica/arquiva; exclusão é só `ADMIN`, exige confirmação e publicação em rascunho ou arquivada.

**Ciclo editorial:** `DRAFT`, `SCHEDULED`, `PUBLISHED`, `UNPUBLISHED`, `ARCHIVED`; `EXPIRED` é estado calculado. `publicPublicationWhere` exige status publicável, `publishAt <= agora` e expiração ausente ou futura. Logo agendamento/expiração não dependem de cron. Expiração remove a elegibilidade pública sem apagar o histórico. Não prometer atualização instantânea numa aba que não refaz consulta.

**Editor:** prévia protegida, revisão antes da publicação, desfazer/refazer de blocos, proteção de saída com alterações e autosave condicionado a rascunho existente após 1,6 s de inatividade. Não afirmar salvamento automático de toda nova publicação desde o primeiro caractere. Conflito 409 interrompe autosave para evitar sobrescrever revisão concorrente.

**Imagens:** `POST /admin/publications/media` recebe binário JPEG/PNG/WebP/AVIF até 4 MB; Sharp verifica formato/pixels e converte para WebP até 1600×1600, saída até 1 MB. Bytes ficam em `PublicationMedia`, no banco, não base64. `PublicationMediaLink` liga imagens às publicações. `GET /publication-media/:file` só serve a visitante imagem vinculada a publicação elegível; equipe autenticada pode pré-visualizar privadas. Declaração de autorização da imagem é exigida, mas a secretaria ainda responde pela autorização real.

**Integração:** `publicPublication` oculta referências a comunidade privada e evento despublicado/cancelado; notícia histórica pode continuar existindo sem divulgar o vínculo indisponível. Categoria arquivada não é apagada, preservando relações. Homepage e página da comunidade usam consultas do mesmo CMS. SEO: títulos, metadados, `Article`/`NewsArticle` no servidor configurado.

**Estado:** funcional por inspeção; teste criação, rascunho, prévia, publicação e despublicação em dados fictícios antes da demonstração. Não vender como WordPress completo: é CMS integrado e específico, sem ecossistema de plugins/temas ou histórico completo de revisões editoriais.

## 6. Portal do fiel

**Pároco:** “Cada fiel pode acompanhar suas contribuições e manter dados básicos da conta.”

**Você:** o login produz uma credencial. O navegador a envia ao pedir histórico; o backend usa a identidade autenticada para filtrar registros. Não basta trocar um nome na tela para acessar outra pessoa.

**Desenvolvedor:** [MemberPortal.jsx](../../frontend/src/components/member/MemberPortal.jsx) usa `GET /member/donations`, `/member/tithe-status`, `PATCH /me`, `POST /me/change-password`, `GET /me/export`, `DELETE /me`. [profile.js](../../backend/src/routes/profile.js) filtra contribuições por `member.userId = req.user.id`; o cliente não escolhe livremente o proprietário. Status mensal considera dízimo **aprovado e confirmado no mês**, não simplesmente data de cadastro.

Perfil permite nome, telefone sujeito às regras de confirmação e preferência de comunicação. E-mail não é alterável por essa rota. A orientação “contate a secretaria” não significa que exista tela administrativa de troca já implementada. Exportação fornece JSON do próprio titular; exclusão exige senha e conserva registros financeiros com anonimização do cadastro quando necessário.

**Não existe:** edição pelo fiel de contribuição já confirmada; módulo de intenções; central de notificações; cobrança recorrente. Marcar `receberComunicados` não comprova campanhas automáticas de mensagens.

**Estado:** funcional por inspeção; novos cadastros e recuperação dependem dos serviços de mensagem. Autenticação detalhada no capítulo 07.

## 7. Dízimo, doações e Pix — memorizar esta distinção

**Pároco:** “O site registra a contribuição e mostra a chave Pix. O pagamento é feito no aplicativo do banco, e a secretaria confere depois.”

**Você:** clicar em registrar cria `Donation` pendente. A chave configurada aparece para copiar. O sistema não consulta extrato bancário e não consegue provar que alguém pagou. A referência é interna e não é comprovante.

**Desenvolvedor:** [TitheForm.jsx](../../frontend/src/components/TitheForm.jsx) envia `POST /donations/pix` com `Idempotency-Key`. [donations.js](../../backend/src/routes/donations.js) valida tipo `TITHE/DONATION`, valor entre 5 e 999999,99 com até duas casas, identidade e chave; persiste Decimal no modelo e retorna instruções. A chave única permite repetição idêntica sem duplicar; reutilizar com payload diferente retorna 409. Nova chave em nova solicitação não detecta sozinha duplicidade de transferência bancária.

**É implementado:** chave Pix fixa configurada no backend e confirmação manual. **Não é implementado:** QR Code, payload EMV “Pix Copia e Cola”, Pix dinâmico, integração bancária, gateway, webhook bancário, consulta de saldo, estorno via banco, recibo fiscal/contábil. O nome `pixCode` no código não transforma a chave em QR nem em payload bancário.

`PATCH /admin/donations/:id/status` permite passar de `PENDING` para `APPROVED` ou `CANCELLED`, registra responsável e auditoria. [donation-rules.js](../../backend/src/services/donation-rules.js) proíbe alterar registro já encerrado. O dashboard soma aprovações internas, não concilia automaticamente o extrato.

**Perguntas financeiras:**

- O dinheiro passa pelo site? **Não.** A transferência ocorre no banco, para o destinatário da chave; conferir titular da chave é responsabilidade operacional.
- O site tem acesso à conta? **Não há integração de acesso bancário no código.**
- Existe taxa? **O código não cobra tarifa; condições do banco/hospedagem precisam ser confirmadas.**
- Posso registrar sem pagar? **Sim: ficará pendente até conferência; registrar não comprova pagamento.**
- Substitui contabilidade? **Não. É controle auxiliar de registros/conferência.**
- Gera comprovante? **Há referência e histórico internos, não comprovante bancário.**

**Estado:** funcional como registro e conferência manual; não demonstrar pagamento real. Antes de produção, acordar procedimento de conferência, correções e responsabilidade institucional.

## 8. Administração, membros e acessos

**Pároco:** “A secretaria vê o que precisa acompanhar, e o administrador controla as contas da equipe.”

**Você:** `Dashboard.jsx` monta visão geral, agenda, comunidades, publicações, contribuições, membros, acessos e perfil. A visibilidade dos menus acompanha o perfil, mas cada endpoint volta a verificá-lo.

**Desenvolvedor:** [admin.js](../../backend/src/routes/admin.js) distingue `staffOnly` e `adminOnly`. `GET /admin/dashboard` agrega valores/contagens de contribuições; `/admin/members` busca dados cadastrais e contagem de contribuições, limitado a 100 resultados; `/admin/users` é restrito a administrador, assim como criar/remover contas de equipe e ler `/admin/audit-logs`. Perfil e alteração de senha também existem.

**Limitações importantes:** módulo Membros é busca/consulta, não CRUD administrativo completo. Não há módulo geral de configurações institucionais. Logs administrativos não equivalem a monitoramento 24h de incidentes. Não prometer permissões configuráveis por ação: o sistema usa papéis fixos `MEMBER`, `SECRETARY`, `ADMIN`.

## 9. Intenções de missa — inexistente nesta versão

Não foram encontrados modelo, endpoint nem tela de intenções nas rotas, componentes ou schema inspecionados. Não demonstrar como pronto. Também não há geração de lista para celebrante, aprovação, reagendamento, cobrança ou notificação de intenções.

**Pároco:** “Esse serviço ainda não está desenvolvido. Precisamos primeiro combinar como a paróquia recebe e confirma os pedidos.”

**Você:** para implementá-lo seria necessário modelar pedido, titular, missa, status, autorização e privacidade; aproveitar os eventos não resolve sozinho essas regras.

**Desenvolvedor:** “Há `AgendaEvent`, mas não entidade de intenção ou workflow associado. Não confundimos evento publicado com solicitação pastoral confirmada.”

Decisões futuras: quem solicita, quem aprova, quais dados ficam privados, prazo, capacidade, cancelamento e como o celebrante recebe os pedidos. Não atribuir regras pastorais ou cobrança à paróquia sem aprovação.

## Resumo de maturidade para a apresentação

| Módulo | Conclusão da inspeção | Condição para demonstrar |
|---|---|---|
| Público, agenda, comunidades, CMS | Fluxos implementados | Backend/banco e registros fictícios verificados |
| Liturgia | Implementada com dependência externa e limitações de licença/estrutura | Confirmar resposta, modo autorizado e plano de falha |
| Fiel e autenticação | Implementados, alguns fluxos dependem de mensagem | Usar conta fictícia previamente validada |
| Contribuições | Registro e conferência manual | Explicar que não é integração bancária |
| Membros administrativo | Consulta/busca parcial frente ao CRUD originalmente desejado | Mostrar apenas operações existentes |
| Intenções e recorrência de eventos | Não implementados | Fora da demonstração principal |

Não confundir “implementado no código” com “pronto para produção”. Homologação, dados, direitos, infraestrutura e procedimentos são verificações distintas.
