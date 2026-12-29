# Paróquia Santa Dulce

O projeto reúne um site público e portais React, uma API Express e um banco MySQL compatível com Prisma. A agenda exibe celebrações publicadas. Fiéis acompanham seus dados e contribuições. A secretaria administra a programação e registra a conciliação Pix.

## Ambiente local isolado

Use Node.js 24, npm, PowerShell 7 e os binários MariaDB para Windows. O script usa um diretório de dados próprio e escuta em `127.0.0.1:33307`. Para uma instalação do MariaDB fora de `Program Files`, informe o diretório dos binários com `-MariaDbBin` ou `MARIADB_BIN`.

```powershell
npm ci
npm ci --prefix backend
npm ci --prefix frontend
pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database dev
npm run dev:local
```

Abra [o site local](http://127.0.0.1:5173/) ou consulte [a saúde da API](http://127.0.0.1:3000/api/health). Os comandos `npm run dev` e `npm run dev:local` usam `.local/mariadb/dev.env` e iniciam o MariaDB isolado se estiver parado. Para usar deliberadamente a configuração de `backend/.env` e as variáveis do ambiente, execute `npm run dev -- --configured`. A pasta `.local` contém dados, logs, credenciais e evidências locais e deve permanecer privada.

| Perfil fictício | E-mail |
| --- | --- |
| Administrador | `admin@example.test` |
| Secretaria | `secretaria@example.test` |
| Fiel | `fiel@example.test` |
| Segundo fiel | `outro.fiel@example.test` |

A senha das quatro contas fictícias é `ContaLocal@2026`. O seed também inclui eventos e contribuições em diferentes estados. O ambiente isolado usa uma chave Pix fictícia. Para exercitar confirmação e recuperação de senha com entrega local, use a suíte de navegador.

## Testes e build

```powershell
pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database test
pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database e2e
npx playwright install chromium
npm run test:all
npm run lint
npm run typecheck
npm run build
```

- `npm test` executa a suíte unitária e os casos de integração quando a base de testes está configurada. `npm run test:unit --prefix backend` executa os casos sem banco.
- `npm run test:e2e` inicia instâncias da API e do Vite nas portas `33080` e `33081`, usando MariaDB, SMTP local, webhook SMS local e Pix fictício. Execute `npx playwright show-report` para abrir o relatório HTML. Defina `E2E_PREVIEW=1` após o build para executar a suíte sobre os arquivos de produção.
- `npm run typecheck` verifica a configuração e a suíte Playwright em TypeScript. A aplicação React e Express está em JavaScript e passa pelas configurações ESLint.
- Para recriar os bancos de testes e conferir a restauração do backup, use `-Action Reset -Database test` ou `-Database e2e` com as respectivas suítes paradas. Veja [operação do backend](backend/OPERATIONS.md).

## Regras de operação

- O registro Pix inicia como `PENDING`. Secretaria e administração podem confirmar ou cancelar uma pendência. A confirmação é manual, entra no total recebido e registra a operação na trilha de auditoria.
- Secretaria e administração podem operar agenda e conciliação, pesquisar fiéis e editar o próprio perfil. A gestão de acessos e a consulta da trilha de auditoria são exclusivas de administradores.
- Cadastros públicos criam fiéis. O login exige confirmação de e-mail ou telefone. A recuperação de senha usa um contato verificado. No portal, o fiel vê somente as próprias contribuições.
- Conteúdo institucional fixo é mantido no frontend. A gestão de agenda aceita título, data, celebrante, observações e estado de publicação.

## Publicação

Configure os segredos de ambiente conforme `backend/.env.example` e os dados públicos validados conforme `frontend/.env.example`. Em produção, use TLS, origem CORS explícita e um proxy configurado para servir o frontend e encaminhar `/api/*` à API. O build usa `/api` por padrão. Defina `VITE_API_URL` na compilação se o backend estiver em outra origem. Variáveis `VITE_` fazem parte do bundle público.

Configure o fallback de navegação para `index.html` nas rotas do site. Para retornar status HTTP 404 em URL inexistente, configure o host para servir a página da aplicação com esse status fora das rotas reconhecidas. Configure SMTP com TLS e o gateway SMS de acordo com os canais que você vai oferecer. Aplique migrations após backup validado e trate históricos legados conforme a documentação de operação. Use segredos e contas institucionais em produção e mantenha `ALLOW_LOCAL_FIXTURES` desabilitado.

Publique o HTML e os ativos da mesma compilação. Configure revalidação do HTML e cache de longa duração nos arquivos que têm hash no nome.

O modo Express aplica política de conteúdo às páginas e cache imutável aos arquivos com hash em `assets/`. Quando esse modo serve um build com `VITE_API_URL` de outra origem, configure também `PUBLIC_SITE_API_ORIGIN` com a origem HTTPS da API. Em hospedagem estática, aplique os cabeçalhos equivalentes na borda e habilite HSTS após verificar o TLS.

Em produção, configure o webhook SMS com HTTPS e mantenha seu token fora da URL. A API de criação de acessos usa `SECRETARY` quando o perfil não é informado. A criação de administradores exige o perfil `ADMIN` explícito.

O [relatório técnico](AUDITORIA.md) registra a validação local e os pontos que dependem da configuração de publicação.
O [relatório do redesign](REDESIGN.md) reúne decisões de interface, comparações de tela e a validação dos fluxos após a mudança visual.
O [relatório de refinamento da secretaria](REFINAMENTO_SECRETARIA.md) documenta a navegação compacta, o calendário mensal e as melhorias nos fluxos administrativos.
O [guia do módulo de comunidades](COMUNIDADES.md) explica o cadastro, a integração com a agenda e a configuração de publicação.
O [relatório da auditoria multiagente](AUDITORIA_RIGOROSA.md) reúne os retestes, as correções e as medições de compatibilidade e desempenho.
O [guia da Liturgia Diária](LITURGIA.md) descreve a integração, o horário da Bahia e as condições para exibir os textos integrais.

O [guia de Notícias e Avisos](PUBLICACOES.md) descreve a operação editorial, as permissões e a configuração local.

