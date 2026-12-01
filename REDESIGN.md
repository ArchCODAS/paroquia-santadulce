# Redesign da Paróquia Santa Dulce dos Pobres

## Diagnóstico inicial

A interface usava React 19 e Vite 8, navegação pela History API, componentes React próprios, um conjunto de ícones e estilos CSS globais. Foram revisados a página inicial, agenda, contribuições, quatro documentos legais, 404, autenticação e recuperação, portal do fiel e todas as seções administrativas.

Na página inicial, a abertura com chamada genérica e a sequência de blocos editoriais empurravam a agenda para baixo, especialmente no celular. O rodapé repetia informações de contato. A secretaria usava a mesma linguagem visual do site, com cabeçalho serifado grande, formulários permanentes junto às tabelas e ações sublinhadas. No portal do fiel, era difícil distinguir a próxima ação do resumo financeiro. Regras antigas no CSS misturavam estilos de páginas com botões, campos, estados e diálogos compartilhados.

## Direção visual e componentes

- **Identidade institucional.** Azul-petróleo, dourado em detalhes e superfícies neutras. Georgia nos títulos editoriais e Geist variável nas interfaces funcionais. A marca ganha o mesmo enquadramento no site, nos portais e na secretaria.
- **Abertura editorial.** O nome da paróquia ocupa o título e o retrato existente de Santa Dulce preserva a presença da padroeira. A agenda publicada vem logo depois da abertura. O botão principal leva diretamente à agenda mensal. Textos foram encurtados e referências institucionais usam os dados existentes.
- **Sistema de design.** Tokens de cor, tipografia, espaçamento, bordas e foco em `design-system.css`. Botões, campos, tabelas, alertas, notificações dispensáveis e estados vazios usam as mesmas bases. O componente `Modal` oferece diálogo e gaveta nativos, com tratamento de Escape e retorno de foco. `ConfirmDialog` reutiliza essa base para operações destrutivas. `ParishMark` centraliza a marca.

## Alterações por área

| Área | Alterações |
| --- | --- |
| Página inicial | Cabeçalho e navegação revistos, abertura em duas colunas, retrato preservado, agenda logo abaixo, seção institucional em estrutura editorial e atalhos para o portal e atendimento. |
| Agenda pública | Calendário editorial com data, horário, título e celebrante, contexto do mês, estados de carregamento, erro e vazio. Na abertura, exibe próximas datas publicadas ou as últimas datas publicadas no mês quando já passaram. |
| Dízimo e doações | Instruções junto ao formulário, organização dos dados e do valor, contraste e espaço de toque. A resposta Pix continua exibindo valor, referência, chave e ação de cópia. |
| Documentos legais, preferências e 404 | Coluna de leitura, hierarquia editorial, acesso pelo rodapé e navegação coerente. Preferências podem ser abertas novamente. |
| Login, cadastro e recuperação | Layout em dois blocos no desktop e leitura em sequência no celular, com rótulos, orientação do modo atual, códigos de confirmação, retorno e feedback no mesmo lugar. A entrada da secretaria usa tipografia funcional e fundo próprio. |
| Portal do fiel | Ações de contribuição, perfil e senha próximas da saudação. O resumo destaca o dízimo do mês. O histórico tem tabela no desktop e linhas com rótulos no celular. A referência completa pode ser aberta por teclado. |
| Secretaria e administração | Barra lateral, cabeçalho compacto, seção ativa, perfil e saída. O menu móvel abre em gaveta com botão de fechar e Escape. A visão geral usa indicadores de contribuições e agenda existentes. A atividade recente aparece apenas para administradores. |
| Agenda da secretaria | Tabela em largura integral, busca, visibilidade e ordenação. Criação e edição em gaveta. Ações menos frequentes em “Mais ações”, com confirmação de exclusão. |
| Conciliação | Indicadores em faixa, filtros e paginação preservados, valores em uma linha e referências expansíveis. No celular, cada linha recebe rótulos. Confirmação e cancelamento continuam em diálogos. |
| Membros, auditoria, acessos e perfil | Pesquisa de fiéis e trilha usam a tabela comum. Os nomes das ações de auditoria são legíveis e o código original continua disponível. O cadastro de acesso abre em gaveta. Perfil e senha ficam em painéis próprios. |

## Validação

A suíte completa registrou **43 verificações aprovadas, 0 reprovadas e 0 ignoradas**. O total inclui 10 testes unitários e de contrato, 10 entradas de integração com banco e 23 casos Chromium sobre o build de produção. Build, lint e tipagem da suíte de testes também passaram.

### Responsividade e acessibilidade

A matriz verificou **360, 390, 768, 1024, 1366 e 1920 px**, além de 320 px para regressão. Foram verificados overflow, presença dos controles, menu móvel, retorno de foco, navegação da agenda, formulários, Pix em ambiente isolado e as operações administrativas anteriores. O axe aplicou os conjuntos de regras A/AA pertinentes às versões 2.0, 2.1 e 2.2 nas telas cobertas. A checagem por teclado incluiu Escape nas gavetas, entrada no perfil e expansão da referência. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

O campo de e-mail da secretaria apresentou contraste de borda de 3,24:1 contra o preenchimento branco a 390 px. O atalho de teclado levou o foco ao conteúdo principal na mesma largura. [Medição de contraste e teclado](.local/redesign/detalhes/contraste-teclado.json)

Em uma checagem adicional no Vite, o total confirmado na visão geral coincidiu com a resposta da API, a gaveta de agenda devolveu foco ao botão de abertura e as seções de agenda, acessos, membros, auditoria e perfil foram abertas em navegador. A primeira rodada identificou que o teste precisa reabrir o menu da linha após atualizar a lista. O fluxo foi revalidado com a interação real.

### Desempenho

| Métrica de build | Antes | Depois |
| --- | ---: | ---: |
| JavaScript inicial, gzip | 73,07 kB | 73,38 kB |
| CSS inicial, gzip | 6,80 kB | 7,92 kB |
| Fonte funcional local | Fonte do sistema | 69,65 kB em WOFF2 variável |

Geist tem fallback do sistema e carregamento `swap`. Os módulos do fiel e da secretaria continuam sob demanda. O CSS inicial ficou cerca de 12 kB menor que a primeira versão do redesign após a retirada de estilos das telas substituídas. Os números acima são do build, sem extrapolação para tempos em redes reais.

Em cinco carregamentos independentes por largura na prévia local de produção, o evento `load` da página inicial teve mediana de 86 ms a 390 px e 83 ms a 1366 px. Os ativos foram servidos pela aplicação local. [Amostras de carregamento](.local/redesign/performance.json)

## Comparações e evidências

| Tela | Antes | Depois |
| --- | --- | --- |
| Inicial desktop | [1366 px](.local/redesign/antes/inicio-1366.png) | [1366 px](.local/redesign/depois/inicio-1366.png) |
| Inicial mobile | [390 px](.local/redesign/antes/inicio-390.png) | [390 px](.local/redesign/depois/inicio-390.png) |
| Agenda pública | [1366 px](.local/redesign/antes/agenda-1366.png) | [1366 px](.local/redesign/depois/agenda-1366.png) |
| Login da secretaria | [1366 px](.local/redesign/antes/login-secretaria-1366.png) | [1366 px](.local/redesign/depois/login-secretaria-1366.png) |
| Secretaria e edição de agenda | [Agenda anterior](.local/redesign/antes/secretaria-1366.png) | [Visão geral](.local/redesign/depois/secretaria-1366.png) · [Agenda](.local/redesign/detalhes/agenda-secretaria-1366.png) · [Gaveta](.local/redesign/detalhes/agenda-drawer-1366.png) |
| Conciliação mobile | [390 px](.local/redesign/antes/conciliacao-390.png) | [390 px, lista filtrada](.local/redesign/depois/conciliacao-filtrada-390.png) |
| Portal do fiel mobile | [390 px](.local/redesign/antes/fiel-390.png) | [390 px](.local/redesign/depois/fiel-390.png) |
| Privacidade | [1366 px](.local/redesign/antes/privacidade-1366.png) | [1366 px](.local/redesign/depois/privacidade-1366.png) |

- [Relatório Playwright](.local/redesign/playwright-report/index.html) · [Log completo](.local/redesign/testes.log) · [Dados dos testes](.local/redesign/playwright.json).
- [Build](.local/redesign/build.log) · [Lint](.local/redesign/lint.log) · [Tipagem da suíte de testes](.local/redesign/typecheck.log).
- [Checagem da secretaria no Vite](.local/redesign/detalhes/checagem.json) · [Revisão adicional do portal e da autenticação](.local/redesign-review/checagem.json).

Os nomes, valores de contribuição e eventos de exemplo nas imagens vêm das bases locais de teste.

## Arquivos e limites

- `frontend/src/App.jsx`, `index.css`, `main.jsx`, `design-system.css`, `public.css` e `frontend/index.html` estruturam estilos, rotas e marca.
- `frontend/src/components/MonthlyAgenda.jsx`, `TitheForm.jsx` e `LegalPages.jsx` dão suporte às páginas públicas. `PortalAuth.jsx`, `PortalAuth.css`, `member/MemberPortal.jsx` e `member/MemberPortal.css` cobrem os fluxos do fiel.
- `frontend/src/components/admin/Dashboard.jsx`, `AdminOverview.jsx`, `AdminTable.jsx`, `AgendaManager.jsx`, `DonationManager.jsx`, `AdminTools.jsx`, `AdminAccessManager.jsx`, `adminLabels.js` e `admin.css` cobrem a secretaria. `ui/Modal.jsx`, `ui/ConfirmDialog.jsx` e `ui/ParishMark.jsx` são reutilizados entre áreas.
- `playwright.config.ts`, `e2e/support.ts`, `e2e/visitor.spec.ts` e `e2e/staff.spec.ts` foram adaptados aos fluxos e resoluções novos. A fonte veio da distribuição oficial, com licença incluída nos arquivos públicos. [Inventário de ativos](ASSET_PROVENANCE.md)

O projeto usa o retrato que já existia. A inclusão de fotografias locais depende de material fornecido pela paróquia, com procedência e autorização. O total de membros não foi exibido porque a API existente de pesquisa devolve resultados limitados e não fornece uma contagem global. Backend, banco e contratos de autenticação e Pix foram preservados. Os testes cobrem Chromium e regras automatizadas de acessibilidade. Permanece uma revisão assistiva em outros motores e leitores de tela para uma declaração formal de conformidade.

