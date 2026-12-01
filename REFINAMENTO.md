# Refinamento visual do site público

## Diagnóstico

A versão anterior já tinha abertura em azul-petróleo, títulos serifados, retrato de Santa Dulce e alternância entre superfícies claras e escuras. A inspeção em 390 e 1366 px mostrou uma separação visual entre retrato e título, um botão de Secretaria com mais destaque que o acesso do fiel e uma seção comunitária organizada como uma lista de definições. A agenda distinguia datas, mas considerava como próximos todos os horários no dia atual. No Pix, o valor ficava separado do tipo pela sequência de campos de contato.

A revisão considerou página inicial, agenda, páginas legais, preferências de cookies e página 404, além dos fluxos compartilhados de contribuição. O inventário de arquivos contém o retrato e o logotipo já utilizados. A origem e a licença da fotografia dependem de confirmação institucional. [Inventário de ativos](ASSET_PROVENANCE.md)

## Alterações e decisões

| Seção | Refinamento |
| --- | --- |
| Cabeçalho | Marca com espaço para quebra de linha, links alinhados, separação entre navegação e acessos, Área do fiel como ação principal e Secretaria como acesso secundário com ícone. Em telas estreitas, o menu tem alvo de pelo menos 44 px, botão identificado, fechamento por Escape e devolução de foco. Em janelas baixas, cabeçalho e aviso de cookies seguem o fluxo da página. |
| Abertura | O retrato foi ampliado no desktop e usa o enquadramento integral também no celular. Legenda curta e uma linha comum conectam a fotografia e o texto. A agenda continua como ação principal. O link secundário encurta o caminho para a seção comunitária. |
| Missas e encontros | Datas agrupam horários, título e celebrante. Somente o primeiro evento futuro do mês exibido recebe o destaque. A marca avança ao chegar a hora agendada. A página inicial prioriza os eventos futuros disponíveis no mês. O carregamento tem um esqueleto estático e o estado vazio orienta a consulta. |
| A vida na paróquia | Uma introdução curta e um bloco editorial de celebração levam à agenda. Vida comunitária e serviço têm leitura própria. A estrutura aceita uma fotografia local autorizada quando ela for disponibilizada. |
| Dízimo e doações | Tipo e valor aparecem juntos, dados de contato formam outro grupo e consentimento fica perto do envio. Valor mínimo, estados de processamento e falha ficam visíveis. Após gerar instruções, o resultado recebe foco. A cópia da chave tem confirmação, e ao iniciar outra contribuição o foco volta ao tipo. |
| Páginas legais e 404 | Largura de leitura ajustada e cabeçalho compartilhado. A navegação e o aviso de preferências continuam acessíveis com ampliação. |

A implementação mantém os componentes e tokens do sistema visual. Os estados de interação usam mudanças de cor, borda ou foco, e a agenda usa um esqueleto sem animação contínua. O enquadramento usa o arquivo de imagem existente.

## Responsividade e acessibilidade

A inspeção final cobriu sete rotas públicas em 360, 390, 768, 1024, 1366, 1440 e 1920 px, com 49 combinações em zoom de 100%. Foram verificadas mais 35 combinações com zoom real de 100%, 125%, 150%, 200% e 400%. As duas matrizes passaram nas verificações de overflow horizontal e nos limites dos controles avaliados. A inspeção visual incluiu a abertura com 360 e 1366 px, a agenda, a seção comunitária e o formulário Pix.

A primeira inspeção geométrica encontrou o botão de menu parcialmente cortado a 360 px, apesar de a página não apresentar rolagem horizontal. O cabeçalho agora permite que a marca ocupe menos largura e quebre em duas linhas, e o teste verifica a posição do controle inteiro.

As observações de zoom usam o zoom da aba do Chromium a partir de uma janela de 1280 × 960, com confirmação da escala e verificação de largura CSS. A suíte também exercita larguras equivalentes a 200% e 400%, o atalho de conteúdo, o menu por teclado, a devolução do foco e a navegação por toque. As verificações automáticas do axe usaram as regras aplicáveis das WCAG 2.2 AA. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [API de zoom do Chrome](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-setZoom)

## Testes técnicos

A execução final de `npm run test:all` aprovou 48 de 48 testes, com 10 unitários, 10 de integração e 28 end-to-end no Chromium. O Playwright registrou zero falhas, testes ignorados ou testes instáveis. Lint, verificação de tipos e build de produção também passaram.

O E2E de Pix usou chave e dados fictícios em uma base isolada. O cenário adicional de agenda controla o relógio e intercepta respostas somente no navegador de teste para verificar a troca do destaque. A checagem direcionada do formulário confirmou a recuperação de falha temporária sem limpar o valor, com a mesma chave de idempotência no novo envio. Backend, permissões, parâmetros financeiros e integrações foram preservados.

O build final mantém o retrato e a fonte que já eram servidos. O JavaScript inicial compactado passou de 73,38 para 74,21 kB e o CSS, de 7,92 para 8,71 kB. O refinamento não acrescenta dependências de produção nem solicita mídia externa. A eventual foto comunitária é carregada sob demanda.

## Capturas comparativas

| Tela | Antes | Depois |
| --- | --- | --- |
| Página inicial, 1366 px | [Antes](.local/refinamento/antes/inicio-1366.png) | [Depois](.local/refinamento/comparacao/inicio-1366.png) |
| Página inicial, 390 px | [Antes](.local/refinamento/antes/inicio-390.png) | [Depois](.local/refinamento/comparacao/inicio-390.png) |
| Agenda na abertura, 1366 px | [Antes](.local/refinamento/antes/agenda-home-1366.png) | [Depois](.local/refinamento/comparacao/agenda-home-1366.png) |
| A vida na paróquia, 1366 px | [Antes](.local/refinamento/antes/comunidade-1366.png) | [Depois](.local/refinamento/comparacao/comunidade-1366.png) |
| Formulário Pix, 1366 px | [Antes](.local/refinamento/antes/pix-1366.png) | [Depois](.local/refinamento/comparacao/pix-1366.png) |
| Página de privacidade, 390 px | [Antes](.local/refinamento/antes/privacidade-390.png) | [Depois](.local/refinamento/comparacao/privacidade-390.png) |

- [Matriz de larguras](.local/refinamento/comparacao/checagem.json) · [Matriz de zoom](.local/refinamento/zoom/checagem.json) · [Captura com zoom de 400%](.local/refinamento/zoom/inicio-400.png).
- [Relatório Playwright](.local/refinamento/playwright-report/index.html) · [Log dos testes](.local/refinamento/testes.log) · [Build](.local/refinamento/build.log) · [Lint](.local/refinamento/lint.log) · [Tipagem](.local/refinamento/typecheck.log).
- [Próximo evento, cenário controlado](.local/agenda-refinement/proximo-evento-390.png) · [Medições da agenda](.local/agenda-refinement/checagem.json) · [Pix mobile](.local/tithe-targeted/form-390.png).

As capturas usam a base de desenvolvimento local. Os eventos com nomes de exemplo identificam registros de teste.

## Arquivos modificados

- `frontend/src/App.jsx`, `frontend/src/public.css`, `frontend/src/index.css` e `frontend/src/lib/institutional-info.js` para cabeçalho, abertura, comunidade e estilos públicos.
- `frontend/src/components/MonthlyAgenda.jsx` e `agenda-refinement.css` para a agenda mensal e sua prévia.
- `frontend/src/components/TitheForm.jsx` e `tithe-refinement.css` para o formulário compartilhado e seu tratamento visual público.
- `frontend/.env.example` e `frontend/README.md` para a configuração de fotografia autorizada.
- `e2e/visitor.spec.ts` para agenda dinâmica, alvos de toque, teclado, 1440 px e verificação geométrica do menu.

## Limites

A inclusão de fotos da comunidade depende de material autorizado e descrição alternativa. O destaque da agenda reflete os eventos carregados para o mês em consulta. A avaliação foi feita no Chromium, com axe e verificações de teclado, zoom e toque. Uma declaração formal de conformidade exige avaliação assistiva mais ampla, incluindo leitores de tela e outros navegadores.

