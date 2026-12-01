# Frontend da Paróquia Santa Dulce

O site usa React e Vite. As rotas públicas apresentam a comunidade, a agenda mensal, as contribuições e as informações legais. O portal do fiel fica em `/fiel`, e a secretaria em `/secretaria`.

## Execução local

Siga a configuração da API e do banco no [guia principal](../README.md). Na raiz, `npm run dev` inicia a API e o frontend. Para iniciar somente o frontend, use `npm run dev --prefix frontend`. O Vite atende em `http://localhost:5173` por padrão.

Por padrão, as requisições usam `/api` e o Vite encaminha chamadas locais para a API. Use `VITE_API_URL` em `frontend/.env` quando o frontend e a API estiverem em origens diferentes. As variáveis `VITE_` ficam visíveis no navegador.

## Foto da comunidade

Para publicar uma fotografia autorizada em “A vida na paróquia”, coloque o arquivo em `frontend/public/community/`. Use um nome simples com extensão JPEG, PNG, WebP ou AVIF. Em `frontend/.env` ou nas variáveis do build, indique o caminho público em `VITE_COMMUNITY_PHOTO_PATH` (por exemplo, `/community/celebracao.webp`) e descreva o que aparece na imagem em `VITE_COMMUNITY_PHOTO_ALT`. A seção usa a composição de texto quando a configuração está ausente ou incompleta.

## Verificação e publicação

- `npm run lint --prefix frontend` verifica o código.
- `npm run build --prefix frontend` gera os arquivos de publicação em `frontend/dist`.
- `npm run test:e2e` roda as jornadas no navegador a partir da raiz. O guia principal descreve o ambiente de testes.

Em hospedagem estática, encaminhe as rotas de navegação para `index.html`, mantenha os arquivos estáticos e `/api` nos destinos próprios e sirva o site por HTTPS. A aplicação exibe uma página de erro para caminhos desconhecidos. O servidor de hospedagem determina o status HTTP da resposta inicial.
