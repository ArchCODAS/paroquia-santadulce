# 09 — Integrações externas e dependências reais

Inspeção de 4/12/2026, com nova consulta ao repositório e à documentação V2 em 5/12/2026 na consolidação. Não foram exibidas configurações secretas. Nenhuma chamada de pagamento ou envio de mensagem real foi feita por esta análise.

## Liturgia: fonte e contrato

**Ao pároco:** “As leituras são consultadas em um serviço de terceiros. A secretaria não precisa atualizá-las diariamente, mas a fonte externa e a autorização dos textos precisam ser tratadas com cuidado.”

**Para você:** `Liturgy.jsx` não busca diretamente no provedor. Chama `/api/liturgia/hoje` ou `/api/liturgia/AAAA-MM-DD`. O backend pede explicitamente dia, mês e ano em `https://liturgia.up.railway.app/v2/`, valida e transforma a resposta para o formato da nossa interface.

**Ao desenvolvedor:** “O adapter `loadDancrfDate` isola o contrato Dancrf V2; `normalizeLiturgy` produz DTO interno, e `createLiturgyService` injeta provider/relógio/limites para testes determinísticos. A interface depende do DTO e não do payload externo.”

Evidências: [liturgy-provider.js](../../backend/src/services/liturgy-provider.js), [liturgy.js serviço](../../backend/src/services/liturgy.js), [liturgy.js rota](../../backend/src/routes/liturgy.js), [Liturgy.jsx](../../frontend/src/components/Liturgy.jsx).

A documentação consultada apresenta a V3 como beta e a V2 com leituras em arrays e extras para celebrações especiais. Isso é coerente com a escolha implementada da V2. Fontes consultadas em 4/12/2026: [repositório Dancrf](https://github.com/Dancrf/liturgia-diaria), [documentação V2](https://github.com/Dancrf/liturgia-diaria/blob/main/docs/v2/README.md). A consulta à documentação não equivale a teste de disponibilidade do endpoint naquele momento.

### Campos efetivamente tratados

| Payload externo | DTO / uso |
|---|---|
| `data` | Deve coincidir exatamente com a data pedida no formato DD/MM/AAAA |
| `liturgia` | Título; classificação separada apenas quando reconhecida no sufixo do texto |
| `cor` | Indicador e texto, sem mudar a identidade do portal |
| `tempoLiturgico`, `semanaLiturgica` | Opcionais; exibidos apenas se fornecidos |
| `leituras.primeiraLeitura/salmo/segundaLeitura/aclamacao/evangelho/extras` | Arrays por grupo, sem assumir uma única leitura |
| `referencia`, `titulo`, `texto`, `refrao` ou `refrão`, `tipo` | Referência e campos opcionais da leitura |
| `oracoes.coleta/oferendas/comunhao/extras` | Textos ou arrays normalizados |
| `antifonas.entrada/comunhao/extras` | Textos opcionais normalizados |
| Chaves adicionais de grupos válidos | Preservadas como outros grupos, dentro das regras de validação |

Não se infere semana litúrgica por IA. A classificação extraída do título é reconhecimento textual, não motor de calendário litúrgico próprio. Os números de versículos já presentes em texto são apresentados em sobrescrito por regra de formatação; não se cria numeração ausente. O payload agrupado V2 não fornece necessariamente sequência global suficiente para todas as celebrações especiais. A interface avisa sobre essa limitação quando há extras. Não promete seleção completa entre múltiplas celebrações diárias da V3.

### Cache e resiliência: números reais

- `Map` em memória do processo, chave por data, até 64 entradas; não Redis nem tabela no banco.
- Resposta fresca por 12 horas; fallback da **mesma data** por até 30 dias em erro temporário.
- Falhas transitórias têm espera local de 1 minuto; ausência 404 por 5 minutos.
- Deduplicação `inFlight` por data; até quatro operações simultâneas e 30 tentativas locais por minuto.
- Timeout externo de 2,8 segundos, no máximo uma tentativa adicional para erros marcados repetíveis.
- JSON até 512 KB, `Content-Type` validado, UTF-8 estrito e redirecionamentos rejeitados.
- `429` respeita espera limitada; entradas inválidas não são usadas como conteúdo.
- Datas reais no formato ISO e intervalo de ±366 dias do dia local.

**Fala oral:** “Se o provedor falhar, podemos reutilizar a liturgia daquela data que já foi consultada. Se ela não existir no cache, mostramos indisponibilidade, sem trocar pela de outro dia.”

Limites: cache desaparece no reinício, não é compartilhado entre instâncias e não é offline no navegador. Não há pré-carga semanal nem monitor administrativo dedicado implementado. Multiplicar instâncias também multiplica limites locais de requisição; isso exige revisão operacional se houver escala maior.

### Atualização da data

Backend usa `Intl.DateTimeFormat` com `America/Bahia`. Frontend `useBahiaToday` calcula próximo limite diário, agenda atualização e verifica também `pageshow`/`visibilitychange`. Sem `?data=`, acompanha hoje; com data explícita, conserva a consulta compartilhada. O calendário mensal é construído localmente: não faz 31 chamadas para desenhar um mês. Marca indisponibilidade apenas quando ela foi conhecida por consulta.

Preferências de fonte ficam em `localStorage` (`paroquia_liturgy_font`). Compartilhamento preserva a data. Botão de impressão foi removido; estilo `@media print` continua permitindo impressão pelo comando do navegador.

### Textos e direitos: o que é comprovado e o que não é

O serviço só disponibiliza textos completos quando a configuração habilita `LITURGIA_FULL_TEXT=1` **e** existe atribuição não vazia em `LITURGIA_TEXT_ATTRIBUTION`. Caso contrário envia referências e a interface aponta para a fonte oficial [Liturgia Diária da CNBB](https://www.cnbb.org.br/liturgia-diaria/).

Essas variáveis são controles técnicos. Não são contrato, licença, prova de autorização ou validação jurídica automática. Os arquivos analisados não apresentam documento que comprove autorização irrestrita para todos os textos. A disponibilidade pública da API e a licença de seu software não resolvem os direitos dos conteúdos. É necessário confirmar titularidade, condições de reprodução, atribuições e impressão antes da divulgação de textos integrais em produção.

**Resposta recomendada:** “A integração é de terceiros, não a apresentamos como API oficial da CNBB. Temos separação técnica entre referências e textos. A autorização dos textos deve ser documentada pela instituição; não seria correto eu afirmar que a configuração do programa substitui essa autorização.”

O calendário geral do provedor pode divergir de celebrações próprias. `LiturgyEventLink.jsx` liga a data de uma missa à consulta, mas isso não garante que aquelas leituras sejam as próprias da missa local. Não há geração de conteúdo religioso por IA nesse fluxo.

## Mensagens de conta: e-mail e SMS

**Pároco:** “A conta pode receber um código para confirmação ou recuperação de acesso, se o serviço de mensagens estiver configurado.”

**Você:** backend cria o código e utiliza um adaptador de entrega. A tela de recuperar senha existir não significa que o servidor já tenha remetente contratado e funcional.

**Desenvolvedor:** [mailer.js](../../backend/src/services/mailer.js) usa Nodemailer/SMTP com timeouts; [sms.js](../../backend/src/services/sms.js) envia JSON `{to, message}` a webhook controlado pela configuração, com token opcional, timeout de 10 segundos e redirecionamentos rejeitados. Não é integração bancária nem webhook público livre. Ausência de configuração produz erro 503 claro.

Não foram confirmados aqui contrato de provedor, entregabilidade de e-mail, créditos de SMS ou custo. Há compartilhamento de destinatário/conteúdo com o serviço de mensagem quando usado. Avaliar contratualmente privacidade e operação. Não demonstrar cadastro novo dependendo de mensagem sem pré-teste; usar conta fictícia já validada como alternativa.

## Mapas, localização e imagens externas

**Pároco:** “O visitante pode localizar a comunidade e abrir uma rota no aplicativo de mapas.”

**Você:** coordenadas cadastradas geram mapa; sem coordenadas, o endereço pode ser usado para a rota. O mapa só é carregado após interação.

**Desenvolvedor:** [Communities.jsx](../../frontend/src/components/Communities.jsx) usa iframe `openstreetmap.org/export/embed.html` com atribuição; [communities.js frontend](../../frontend/src/lib/communities.js) monta URL Google Maps ou utiliza `mapUrl`. Não há Leaflet nem API de geocodificação automática. A ação abre um terceiro, com suas condições e disponibilidade.

Fotos de comunidades são URLs; CMS aceita URLs HTTPS ou mídia própria armazenada em bytes. O carregamento de imagens externas ocorre no navegador, não significa que o servidor faça download irrestrito de URLs. Ainda há dependência da origem da imagem e possíveis implicações de privacidade/disponibilidade. Não existe evidência de serviço de imagens pago obrigatório.

## Pix: integração externa que NÃO existe

**Pároco:** “O pagamento acontece no banco do fiel. O nosso portal apenas informa a chave e organiza o registro para conferência.”

**Você:** não há consulta de saldo, transação iniciada pelo servidor, QR gerado, gateway nem webhook de liquidação. O nome do endpoint `/donations/pix` descreve o fluxo de instruções, não uma conexão com banco.

**Desenvolvedor:** `donations.js` persiste a chave configurada em `pixCode`; `TitheForm` copia esse texto. É uma chave fixa, não uma cobrança Pix dinâmica ou payload EMV. A aprovação é uma mutação administrativa protegida. Consultar capítulos 07 e 08 para regras e limites.

## Perguntas rápidas

| Pergunta | Resposta segura |
|---|---|
| Quem atualiza a liturgia? | O provedor; nosso sistema consulta automaticamente por data. |
| É API oficial da CNBB? | Não a identificamos como oficial; é a integração Dancrf. |
| Posso ver dia anterior? | Sim, dentro do intervalo suportado pelo nosso serviço e da disponibilidade do provedor. |
| Funciona sem internet? | Não há modo offline completo. Cache no servidor pode reduzir dependência do provedor, mas o usuário precisa acessar o site. |
| Tem custo? | Não há credencial de cobrança no adapter litúrgico. Isso não é promessa de gratuidade permanente ou disponibilidade contratual; hospedagem e mensagens são questões separadas. |
| Posso trocar a API? | O adapter e DTO facilitam a troca, mas contratos, fidelidade e direitos da nova fonte precisam ser validados. |
| A secretaria edita os textos bíblicos? | Não há editor manual de liturgia; conteúdo vem da integração. |
| Um erro da API derruba todo o site? | O módulo trata erro separadamente; a expectativa de isolamento está implementada, com testes de falhas disponíveis. |

## Testes existentes, não reexecutados por este subestudo

`backend/test/liturgy.test.js`, `liturgy-http.test.js`, `e2e/liturgy.spec.ts` incluem cenários para normalização, falhas e leitura. Mocks/fixtures são evidência de comportamento controlado, não de autorização editorial ou SLA do provedor. Evidência de teste real atual deve ser distinguida dos testes já documentados historicamente em [LITURGIA.md](../../LITURGIA.md).
