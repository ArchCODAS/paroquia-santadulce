# Perguntas do pároco — 30 situações reais

Use a resposta curta primeiro. A explicação complementar só é necessária se houver interesse. Itens a confirmar são decisões, não promessas.

## 1. O que a paróquia ganha?

**Resposta oral:** “Um canal de comunicação e ferramentas para a secretaria.”

**Complemento:** Agenda, comunidades e publicações usam dados administrados no sistema.

**Confirmar:** Prioridades pastorais e quem operará cada módulo.

## 2. Substitui o atendimento presencial?

**Resposta oral:** “Não; complementa o atendimento.”

**Complemento:** Não há automação de decisões pastorais nem cadastro sacramental completo.

**Confirmar:** Canais de atendimento que continuarão disponíveis.

## 3. Quem atualiza as notícias?

**Resposta oral:** “Secretaria e administradores autorizados.”

**Complemento:** O CMS permite criação, revisão, publicação e programação.

**Confirmar:** Responsáveis e política editorial.

## 4. Precisa saber programar?

**Resposta oral:** “Não para operar os módulos administrativos existentes.”

**Complemento:** Informações fixas e mudanças de funcionalidade ainda exigem manutenção.

**Confirmar:** Treinamento e apoio da equipe.

## 5. Posso cadastrar outra capela?

**Resposta oral:** “Sim, pelo cadastro de comunidades.”

**Complemento:** Nome, slug, status e informações opcionais formam uma página dinâmica.

**Confirmar:** Dados e fotografias autorizados.

## 6. Cada comunidade tem sua programação?

**Resposta oral:** “Sim, pelos eventos vinculados a ela.”

**Complemento:** Horários habituais e celebrações efetivamente agendadas são distintos.

**Confirmar:** Quem confirma a programação.

## 7. Posso corrigir uma notícia?

**Resposta oral:** “Sim; ela pode ser editada e despublicada.”

**Complemento:** O backend valida revisão e elegibilidade pública.

**Confirmar:** Quem aprova correções institucionais.

## 8. Podemos programar um aviso?

**Resposta oral:** “Sim, com datas de publicação e expiração.”

**Complemento:** A consulta aplica as datas sem depender só de um processo agendador.

**Confirmar:** Data, horário e responsável pela revisão.

## 9. O aviso desaparece para sempre?

**Resposta oral:** “Expirar não apaga o histórico administrativo.”

**Complemento:** A expiração retira o conteúdo das áreas públicas ativas.

**Confirmar:** Política de retenção e arquivo.

## 10. Funciona no celular?

**Resposta oral:** “Há interface responsiva; precisamos ensaiar nos aparelhos usados.”

**Complemento:** Layouts e componentes adaptam menus e conteúdo.

**Confirmar:** Validação nos dispositivos da secretaria.

## 11. Quem cadastra a liturgia?

**Resposta oral:** “O sistema consulta uma API automaticamente.”

**Complemento:** A API é de terceiros e usa consulta por data.

**Confirmar:** Direitos dos textos e adequação ao calendário local.

## 12. A liturgia é oficial da CNBB?

**Resposta oral:** “Não posso apresentar a API como oficial.”

**Complemento:** O provedor identificado é Dancrf; disponibilidade não prova vínculo institucional.

**Confirmar:** Fonte original e autorização de reprodução.

## 13. Se faltar internet, para tudo?

**Resposta oral:** “Depende de onde o sistema está hospedado e da função.”

**Complemento:** O ambiente local pode manter dados locais; liturgia, mapas e entregas externas dependem da rede.

**Confirmar:** Plano de contingência da hospedagem.

## 14. O dinheiro passa pelo site?

**Resposta oral:** “O site registra a contribuição e informa a chave Pix.”

**Complemento:** Não há processamento bancário implementado.

**Confirmar:** Chave institucional correta antes do uso real.

## 15. O Pix é confirmado automaticamente?

**Resposta oral:** “Não, a secretaria confere e confirma.”

**Complemento:** PENDING só passa a APPROVED por operação administrativa autorizada.

**Confirmar:** Procedimento de conciliação com extrato.

## 16. Uma pessoa pode registrar e não pagar?

**Resposta oral:** “Sim; por isso o registro nasce pendente.”

**Complemento:** Registrar intenção de contribuição não demonstra transferência.

**Confirmar:** Tratamento administrativo de pendências.

## 17. Existe comprovante?

**Resposta oral:** “O registro interno não é comprovante bancário.”

**Complemento:** Não há emissão de comprovante do banco pelo sistema.

**Confirmar:** Necessidades de recibos e orientação contábil.

## 18. Substitui a contabilidade?

**Resposta oral:** “Não.”

**Complemento:** Há registro e conciliação de contribuições, não escrituração contábil completa.

**Confirmar:** Integração ou procedimento da contabilidade.

## 19. Há taxa por Pix?

**Resposta oral:** “O código não implementa cobrança de taxa.”

**Complemento:** Tarifas bancárias e custos dos prestadores dependem dos contratos.

**Confirmar:** Condições da instituição financeira.

## 20. Posso receber intenções de missa?

**Resposta oral:** “Esse módulo ainda não está implementado.”

**Complemento:** Não há modelo, endpoints e fluxo completos correspondentes.

**Confirmar:** Regras pastorais, privacidade e eventual desenvolvimento.

## 21. Quem vê dados dos fiéis?

**Resposta oral:** “O próprio fiel e perfis autorizados conforme a operação.”

**Complemento:** As rotas verificam perfil e vínculo no servidor.

**Confirmar:** Lista nominal de funcionários e política de acesso.

## 22. Você consegue ver as senhas?

**Resposta oral:** “O banco guarda hashes, não a senha original.”

**Complemento:** No login bcrypt compara a senha fornecida com o hash.

**Confirmar:** Proteção dos acessos ao servidor e backups.

## 23. É impossível invadir?

**Resposta oral:** “Não existe essa garantia.”

**Complemento:** Há validação, autorização, limitação de tentativas e outras proteções.

**Confirmar:** Revisões periódicas e plano de incidente.

## 24. Está adequado à LGPD?

**Resposta oral:** “Há recursos técnicos de privacidade, mas isso não basta para declarar conformidade.”

**Complemento:** Existe exportação e exclusão/anonimização parcial; retenção exige decisão.

**Confirmar:** Avaliação jurídica e responsabilidades institucionais.

## 25. Quanto custa manter?

**Resposta oral:** “Ainda precisamos fechar um orçamento.”

**Complemento:** Código e dependências não equivalem a domínio, hospedagem, suporte e serviços gratuitos.

**Confirmar:** Propostas e contratos reais.

## 26. Seu computador precisa ficar ligado?

**Resposta oral:** “Na demonstração local, sim; em produção será o servidor contratado.”

**Complemento:** A implantação definitiva ainda precisa ser confirmada.

**Confirmar:** Hospedagem e disponibilidade desejada.

## 27. Há backup?

**Resposta oral:** “Existe ferramenta de backup, mas precisamos comprovar a operação regular.”

**Complemento:** Um script não prova cópias recentes nem restauração.

**Confirmar:** Frequência, retenção, armazenamento e responsável.

## 28. Outro desenvolvedor pode manter?

**Resposta oral:** “A stack é conhecida e há código e documentação.”

**Complemento:** A transferência exige acesso institucional, ambiente reproduzível e acompanhamento.

**Confirmar:** Titularidade, acesso ao repositório e suporte.

## 29. Você usou inteligência artificial?

**Resposta oral:** “Sim, como ferramenta de desenvolvimento e análise.”

**Complemento:** O resultado precisa de revisão, testes e compreensão; não atribuo a mim tarefas que não realizei.

**Confirmar:** Minha participação específica deve ser explicada por mim.

## 30. Qual o próximo passo para colocar no ar?

**Resposta oral:** “Homologar conteúdo e operação antes de abrir aos fiéis.”

**Complemento:** Validar produção, contas, direitos, backups, privacidade e treinamento.

**Confirmar:** Responsáveis, prazo realista e aprovação institucional.

