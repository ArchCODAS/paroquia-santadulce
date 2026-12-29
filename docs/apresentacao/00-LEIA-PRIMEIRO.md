# Preparação para apresentar o sistema paroquial

Análise iniciada em **4 de dezembro de 2026**, consolidada em **5 de dezembro de 2026**, data prevista para a apresentação no pedido original. Este material descreve o código local, incluindo alterações ainda não consolidadas em commit. Não é certificação de segurança, parecer jurídico ou comprovação de implantação em produção.

## Comece aqui

1. [Consulta rápida](18-CONSULTA-RAPIDA.md): fatos que você não deve confundir.
2. [Visão geral](01-VISAO-GERAL.md): apresentação de um minuto e participação da IA.
3. [Roteiros](15-ROTEIRO-DE-APRESENTACAO.md): escolha 5, 15 ou 30 minutos.
4. [Checklist](19-CHECKLIST.md): ensaie no mesmo computador da apresentação.
5. [Perguntas do pároco](12-PERGUNTAS-DO-PAROCO.md).
6. [Limitações](16-LIMITACOES-E-RISCOS.md): demonstração não significa produção.
7. [Perguntas técnicas](13-PERGUNTAS-TECNICAS.md), acompanhadas dos capítulos de referência.

## Material de aprofundamento

- [Stack](02-STACK-TECNOLOGICA.md), [arquitetura](03-ARQUITETURA.md), [frontend](04-FRONTEND.md), [backend](05-BACKEND.md).
- [Banco](06-BANCO-DE-DADOS.md), [segurança](07-AUTENTICACAO-E-SEGURANCA.md), [módulos](08-MODULOS-DO-SISTEMA.md).
- [Integrações](09-INTEGRACOES-EXTERNAS.md), [infraestrutura e custos](10-INFRAESTRUTURA-E-CUSTOS.md), [privacidade](11-LGPD-E-PRIVACIDADE.md).
- [Glossário](14-GLOSSARIO.md) e [planos de estudo](17-PLANO-DE-ESTUDOS.md).

## Como interpretar as evidências

**Inspecionado:** encontrado no código. **Executado nesta análise:** comando ou navegação realmente realizado, com resultado explicitado. **Histórico:** resultado descrito nos relatórios anteriores, não repetido aqui. **Pendente:** depende de teste, contratação ou decisão institucional. A existência de um teste não significa que ele passou hoje.

Não foram alterados fontes, migrations, credenciais ou regras de negócio para preparar este material. Os novos arquivos estão nesta pasta. Contas e senhas não são reproduzidas aqui. Não projete arquivos de ambiente nem bancos com dados reais.

## Cinco frases essenciais

- “O sistema integra informação pública e ferramentas de trabalho da secretaria.”
- “As permissões são verificadas no servidor; esconder o acesso à secretaria não é a proteção.”
- “Registrar uma contribuição não comprova um pagamento. A conferência é manual.”
- “A liturgia é obtida de um provedor de terceiros; direitos dos textos e calendário local precisam de confirmação.”
- “Temos uma implementação demonstrável, mas operação em produção exige responsáveis, infraestrutura, backups e validação.”
