# Checklist de ensaio e apresentação

Não marque automaticamente os itens abaixo como aprovados. Eles exigem verificação no computador e ambiente escolhidos para a apresentação.

## Antes de abrir a sala

- [ ] Confirmar que a base é exclusivamente de demonstração, sem dados reais.
- [ ] Confirmar que a chave Pix é fictícia; não realizar pagamentos.
- [ ] Verificar Node, frontend, backend e processo MariaDB local.
- [ ] Abrir `/api/health` no backend e confirmar banco conectado.
- [ ] Abrir homepage e revisar os dados institucionais exibidos.
- [ ] Testar login SECRETARY e logout, sem projetar senha.
- [ ] Testar login MEMBER e acesso só ao próprio histórico.
- [ ] Guardar credenciais fora da documentação pública e da projeção.
- [ ] Revisar comunidade fictícia, imagem autorizada, endereço e agenda.
- [ ] Preparar evento futuro fictício em rascunho para publicar no ensaio.
- [ ] Preparar notícia fictícia curta, capa autorizada e categoria.
- [ ] Testar prévia protegida e publicação; atualizar a página pública.
- [ ] Confirmar liturgia atual, calendário e mensagem alternativa em caso de falha.
- [ ] Confirmar o status de permissão dos textos litúrgicos; não declarar licença sem evidência.
- [ ] Preparar contribuição fictícia pendente, sem operação bancária.
- [ ] Não incluir intenções de missa e recorrência como funcionalidades disponíveis.
- [ ] Testar menu mobile, calendário, formulários, tabelas e zoom 100%.
- [ ] Conferir imagens, links internos, fontes e saída de áudio/notificações do computador.
- [ ] Fechar abas pessoais, mensageiros, terminais e gerenciadores de senha.
- [ ] Testar internet e preparar material local de contingência.
- [ ] Combinar o que será decidido: publicação, privacidade, custos, responsáveis e suporte.

## Observações efetivamente executadas nesta análise

Em 04/12/2026, Chromium headless acessou `http://127.0.0.1:5173` nas rotas `/`, `/comunidades`, `/agenda`, `/liturgia-diaria`, `/noticias`, `/fiel` e `/secretaria`. As sete responderam HTTP 200, apresentaram título/H1 e não tiveram overflow horizontal na viewport padrão utilizada (1280 × 720). `/fiel` e `/secretaria` foram apenas telas de entrada sem autenticação. HTTP 200 não comprova conteúdo carregado da API, autorização de login nem fluxo CRUD.

As verificações técnicas adicionais e seus limites estão no [diagnóstico](16-LIMITACOES-E-RISCOS.md). Relatórios antigos não devem ser apresentados como testes executados hoje.

## Durante e depois

- [ ] Explicar que é demonstração local, quando for o caso.
- [ ] Não abrir exportações de dados pessoais ou trilhas de auditoria reais.
- [ ] Não efetuar alterações de infraestrutura ao vivo.
- [ ] Registrar dúvidas sem inventar respostas.
- [ ] Encerrar as sessões ao terminar.
- [ ] Arquivar/despublicar apenas os registros fictícios criados no ensaio.
- [ ] Registrar decisões e responsáveis institucionais antes da disponibilização pública.
