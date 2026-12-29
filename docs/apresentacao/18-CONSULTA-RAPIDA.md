# Folha de consulta rápida

**Stack:** JavaScript/JSX, React 19, Vite 8; Node.js 24+, Express 5; Prisma 5 e MySQL compatível/MariaDB local. CSS próprio. TypeScript na suíte E2E/configuração, não em toda a aplicação.

**Arquitetura:** navegador → API HTTP/JSON → validação/permissões → Prisma → banco. SPA, não Next.js. Fonte: `App.jsx`, `server.js`, `schema.prisma`.

**Autenticação:** bcrypt custo 12; JWT HS256 de 15 minutos em `sessionStorage`; Bearer; servidor consulta perfil e versão de sessão. Sem 2FA implementado.

**Pix:** registro pendente + chave; confirmação manual. Sem API bancária, QR EMV, webhook ou comprovante bancário.

**Liturgia:** Dancrf V2, provedor terceiro; America/Bahia; cache em memória por data; direitos dos textos precisam de comprovação independente da configuração. Sem botão Imprimir.

**Hospedagem/custo:** ambiente local documentado; produção, domínio e orçamento não comprovados. Software instalado não equivale a hospedagem gratuita.

## As 20 perguntas mais prováveis

1. **Para que serve?** Organizar a comunicação pública e o trabalho da secretaria.
2. **Quem atualiza?** Secretaria e administrador nos módulos dinâmicos; conteúdo fixo ainda depende de manutenção.
3. **Funciona no celular?** Há layouts responsivos e testes; confira o aparelho que será utilizado.
4. **Posso cadastrar outra comunidade?** Sim, pelo painel, com slug e informações opcionais.
5. **Uma comunidade tem agenda?** Os eventos vinculados aparecem na sua página quando elegíveis para publicação.
6. **Posso programar notícia?** Sim, a elegibilidade usa status e data de publicação.
7. **Aviso vence?** Sai das áreas públicas ativas quando expira; o histórico não é apagado automaticamente.
8. **Quem publica?** SECRETARY e ADMIN; exclusão definitiva de publicação é restrita ao ADMIN e a condições.
9. **A liturgia é cadastrada manualmente?** Não; o backend consulta a API por data.
10. **É API oficial da CNBB?** Não há evidência disso; é um projeto de terceiros.
11. **Os textos estão autorizados?** A configuração não prova direitos; precisamos da autorização institucional aplicável.
12. **E se a API cair?** Cache da mesma data quando disponível; senão, mensagem de indisponibilidade.
13. **O Pix é automático?** O registro é automático; a conferência do recebimento é manual.
14. **O site acessa a conta bancária?** Não há integração bancária implementada.
15. **Onde fica a senha?** No banco como hash bcrypt, não como texto original.
16. **Um fiel entra na secretaria?** O servidor exige perfil autorizado, além da interface.
17. **É totalmente seguro?** Há controles e testes, mas nenhum sistema é invulnerável.
18. **Há intenções de missa?** Ainda não há módulo implementado.
19. **Quanto custa?** Ainda é preciso definir hospedagem, domínio, serviços e manutenção; não há valor fechado comprovado.
20. **Foi usada IA?** Sim. Como ferramenta de desenvolvimento e análise, com necessidade de revisão e validação.

**Próximos passos:** homologação pastoral, dados institucionais reais autorizados, direitos dos conteúdos, responsável técnico, hospedagem/TLS, backup restaurável, testes no destino e plano de suporte.

**Se não souber:** “Não confirmei esse detalhe. Vou verificar a implementação e a configuração antes de afirmar.”
