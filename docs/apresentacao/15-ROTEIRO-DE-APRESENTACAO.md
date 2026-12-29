# Roteiros e demonstração prática

Faça a demonstração em base local isolada com dados fictícios. Não rode reset, migrations ou seeds improvisados diante do público. Não abra `.env`, terminal com segredos, auditoria com dados reais ou contas pessoais.

## Versão de 5 minutos

| Tempo | Tela/ação | Fala e destaque | Possível pergunta |
|---|---|---|---|
| 0–1 | `/` | Use a abertura do capítulo 01. Comunicação e organização. | Qual problema resolve? |
| 1–2 | `/comunidades` e uma página individual | Informação cadastrada uma vez, relacionada à agenda. | Posso adicionar outra capela? |
| 2–3 | `/agenda` e `/noticias` | Conteúdo publicado pela secretaria. | Quem atualiza? |
| 3–4 | `/secretaria` já autenticada em sessão fictícia | Mostre uma lista e um formulário sem pressa. | É difícil usar? |
| 4–5 | Voltar ao público | Contribuições têm conferência manual; decisões para implantação. | Quanto custa? |

Evite código, enumerações de bibliotecas e cadastro ao vivo longo. Não gastar tempo com login se ele já foi ensaiado.

## Versão de 15 minutos

| Tempo | Demonstração | O que falar | Detalhe técnico suficiente |
|---|---|---|---|
| 0–2 | Homepage | Objetivo e usuários | Dados públicos e privados são separados |
| 2–4 | Comunidade e agenda filtrada | Um local tem seus eventos | Relacionamento, não duplicação |
| 4–6 | Liturgia e seleção de data | Atualização externa; origem e limites | Cache da mesma data, não texto inventado |
| 6–8 | Notícia pública | Autonomia editorial | Rascunhos não entram na consulta pública |
| 8–11 | Secretaria: evento fictício e publicação preparada | Fluxo de revisão e publicação | Validação e autorização no servidor |
| 11–13 | Portal do fiel/contribuição de teste preparada | Histórico e pendência | Registro não é comprovante bancário |
| 13–15 | Limitações e próximos passos | Responsáveis, custos e homologação | Produção ainda exige operação definida |

Perguntas esperadas: textos da liturgia são oficiais? Quem pode publicar? Como conferir o Pix? Responda com os limites dos capítulos 08–10.

## Versão de 30 minutos

| Tempo | Conteúdo | Ênfase |
|---|---|---|
| 0–3 | Objetivo e abertura | Benefício pastoral, não substituição das decisões da paróquia |
| 3–7 | Homepage, comunidades, agenda | Navegação mobile e relação entre registros |
| 7–10 | Liturgia | Data, índice de leitura, fontes e indisponibilidade |
| 10–13 | Notícias e avisos | Página individual, categoria, validade |
| 13–18 | Secretaria: criar/editar evento e notícia de teste | Revisar, publicar, recarregar público |
| 18–21 | Fiel, perfil e histórico | Isolamento de contas, sem revelar dados privados |
| 21–24 | Conciliação de registro fictício | Aprovação manual e rastreabilidade |
| 24–27 | Diagrama de arquitetura e segurança | React → Express → Prisma → banco; JWT e perfis |
| 27–30 | Limitações, responsabilidades e perguntas | Hospedagem, backup restaurável, direitos e suporte |

Não apresente intenções de missa, recorrência, QR bancário, notificações ou dashboards de integrações como existentes. Detalhes de índices e transações ficam para perguntas técnicas.

## Ensaio operacional com dados fictícios

1. Abra `/` em 100% de zoom e confirme que não aparece link público para a Secretaria.
2. Em `/comunidades`, escolha uma comunidade fictícia já preparada. Mostre só campos preenchidos, horários habituais e eventos publicados. Diga que o horário habitual não confirma uma missa específica.
3. Em `/agenda`, filtre por comunidade; mostre nome, horário, local e tipo. Não mude o relógio do computador para simular datas.
4. Em `/liturgia-diaria`, selecione uma data suportada, altere tamanho da fonte e abra uma referência. Se a API falhar, mostre a mensagem e explique o cache. Não há botão Imprimir na liturgia.
5. Em `/noticias`, abra uma publicação fictícia com conteúdo revisado.
6. No formulário de contribuição, explique as etapas. Só registre teste se a base e a chave forem comprovadamente fictícias. Não abra o aplicativo bancário.
7. Entre no `/fiel` com conta de demonstração, mostre perfil e histórico. Não exporte dados em público desnecessariamente.
8. Acesse `/secretaria` diretamente. Use conta SECRETARY para demonstrar permissões reais.
9. Crie uma celebração fictícia com data futura, local e título que indiquem teste. Salve como rascunho. Confira sua ausência no público, publique e recarregue a agenda.
10. Crie uma notícia fictícia curta, categoria e resumo; pré-visualize; publique; recarregue `/noticias`. Agendamento e expiração podem ser explicados por registros preparados, sem ficar esperando relógio ao vivo.
11. Mostre uma pendência fictícia na conciliação. Só confirme se já houver cenário de teste preparado; reforce que isso representa conferência administrativa, não consulta ao banco.
12. Encerre sessão. Despublique/arquive dados de demonstração depois, exclusivamente no ambiente de teste.

O impacto visual vem da comunidade, agenda e leitura editorial. O valor operacional aparece quando uma alteração administrativa chega ao público após nova consulta. Não prometa atualização em tempo real via WebSocket: não foi identificada essa infraestrutura.

## Plano alternativo

- **Internet indisponível:** app e banco locais podem continuar; liturgia, mapas, e-mail/SMS externos podem falhar. Use conteúdo já disponível e explique a dependência. Cache em memória se perde com reinício.
- **API litúrgica indisponível:** continue comunidades, agenda e CMS; não substitua a data por outra silenciosamente.
- **Servidor local indisponível:** use este material e capturas previamente autorizadas e sanitizadas; não finja operação ao vivo. Prepare as capturas no ensaio.
- **Erro de login:** verifique ambiente antes; use a sessão de demonstração previamente testada, sem contornar autorização.
- **Erro de publicação:** preserve o formulário, registre mensagem e retome outra seção. Não execute correções de banco durante a apresentação.

Combine previamente quem aprova conteúdo, quem concilia valores e quem assume manutenção. Hospedagem e contratos devem ficar em contas institucionais administradas por responsáveis designados.
