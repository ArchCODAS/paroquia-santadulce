# Operação do back-end

## Banco local isolado no Windows

Instale o MariaDB para Windows e mantenha os binários `mariadbd`, `mariadb`, `mariadb-install-db` e `mariadb-dump` disponíveis. A configuração foi validada com MariaDB 13.0.2. O script local usa a instalação dos binários para iniciar outra instância, com pasta de dados sob `.local/mariadb/data` e escuta exclusiva em `127.0.0.1:33307`. Um serviço MariaDB já existente pode continuar na sua porta habitual. Quando necessário, indique a pasta `bin` com `-MariaDbBin` ou `MARIADB_BIN`.

Na raiz do projeto, instale as dependências e prepare o banco de desenvolvimento:

```powershell
npm ci --prefix backend
npm ci --prefix frontend
pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database dev
```

Em terminais separados, inicie a API e o frontend:

```powershell
node --env-file=.local/mariadb/dev.env backend/server.js
npm run dev --prefix frontend -- --host 127.0.0.1
```

O frontend fica em `http://127.0.0.1:5173` e a API em `http://127.0.0.1:3000/api`. Para o banco, use `-Action Status` para conferir a disponibilidade, `-Action Stop` para encerrar a instância isolada e `-Action Start` para reiniciá-la com a mesma pasta de dados. O script gera credenciais diferentes para `paroquia_dev`, `paroquia_test` e `paroquia_e2e_test`. Os arquivos `.local/mariadb/*.env` são ignorados no controle de versão. Ao iniciar a API manualmente, mantenha as variáveis de outro ambiente fora do processo porque elas têm precedência sobre `--env-file`.

Os seeds locais exigem autorização explícita por `ALLOW_LOCAL_FIXTURES=true`, `NODE_ENV=development` ou `test` e conexão loopback a banco dedicado terminado em `_dev` ou `_test`. Os arquivos gerados pelo script atendem aos critérios. Há quatro contas, dois eventos, quatro contribuições e dois registros de conciliação. Os eventos de exemplo acompanham o mês da paróquia e os lançamentos mantêm valores e histórico em novas execuções.

| Perfil local | E-mail |
| --- | --- |
| Administração | `admin@example.test` |
| Secretaria | `secretaria@example.test` |
| Fiel | `fiel@example.test` |
| Segundo fiel para verificar isolamento | `outro.fiel@example.test` |

A senha das quatro contas locais é `ContaLocal@2026`. A chave Pix de exemplo é `chave@exemplo.invalid`. Em ambientes com configuração própria, `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` permitem criar apenas a conta administrativa inicial. Executar o seed novamente preserva o perfil e a senha de uma conta existente.

## Aplicar alterações do banco

Execute os comandos abaixo no diretório `backend`, no mesmo ambiente que hospeda a API e usa o `DATABASE_URL` de produção:

1. Faça backup do banco e verifique uma restauração isolada.
2. Execute `npm run db:status` para conferir o histórico de migrações.
3. Confira a existência de valores não positivos com `SELECT COUNT(*) FROM Donation WHERE amount <= 0`. Se houver registros, concilie as divergências com o histórico financeiro antes da migração.
4. Se o histórico estiver íntegro e estas verificações forem aprovadas, execute `npm run db:deploy` e reinicie a API. Use uma conta de migração com DDL no schema e uma conta de execução da API com os privilégios de leitura e escrita necessários.

`db:deploy` aplica somente migrações versionadas em `prisma/migrations`. A migração `20260810000000_agenda_events` cria a tabela `AgendaEvent` exigida pela agenda. Se o status apontar histórico ausente, migração falha ou tabelas legadas sem histórico, não aplique a migração inicial diretamente: faça backup e prepare uma migração de transição que preserve os dados existentes.

As migrações `20261130100000_staff_agenda_and_query_indexes`, `20261130110000_require_positive_donations` e `20261130120000_invalidate_unverified_email_reset_codes` acrescentam o perfil `SECRETARY`, o controle de publicação e índices para agenda pública, auditoria, equipe e consultas financeiras. Elas também exigem valores positivos de contribuição e invalidam códigos pendentes de redefinição emitidos pelo fluxo anterior em contas verificadas apenas por SMS. Eventos antigos continuam publicados. Registros financeiros antigos conservam quantias, referências e vínculos, inclusive quando a data histórica de confirmação é desconhecida.

## Monitoramento

Execute `npm run monitor` a cada minuto pelo agendador do sistema. Defina `HEALTHCHECK_URL=https://seu-dominio/api/health` para validar a disponibilidade HTTP da API e a consulta ao MySQL. O comando retorna código `0` somente quando todas as verificações passam e `1` em qualquer indisponibilidade.

Exemplo no cron: `* * * * * cd /caminho/backend && HEALTHCHECK_URL=https://seu-dominio/api/health npm run monitor`.

## Backups

Execute `npm run backup:db` diariamente, fora do horário de maior uso. O script usa `mysqldump` com transação consistente, rotinas e eventos, e grava arquivos SQL em `backend/backups` (ou em `BACKUP_DIR`). Configure `MYSQLDUMP_BIN` se o utilitário estiver fora do `PATH`, inclusive para usar `mariadb-dump.exe` no Windows. O arquivo `.sql` aparece após a conclusão da escrita e o encerramento bem-sucedido do utilitário.

Exemplo no cron diário: `0 2 * * * cd /caminho/backend && npm run backup:db`. No Agendador de Tarefas do Windows, cadastre esses mesmos comandos nas frequências indicadas, em uma conta de serviço com acesso somente ao banco e ao diretório de backup.

Envie os backups para armazenamento externo criptografado, retenha ao menos 30 cópias diárias e teste uma restauração em ambiente isolado mensalmente.

## Testes de integração

Prepare um banco descartável antes de executar as suítes com persistência. Na raiz do projeto:

```powershell
pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database test
node --env-file=.local/mariadb/test.env --test backend/test/integration.test.js backend/test/database.test.js
```

O ambiente de testes usa `NODE_ENV=test`, `RUN_DB_INTEGRATION_TESTS=true` e banco local com nome terminado em `_test`. Para testar em outra instalação local, adapte `backend/.env.test.example` e mantenha um banco dedicado.

Encerre a aplicação ou suíte que usa o banco antes de recriá-lo. `pwsh -NoProfile -File scripts/local-db.ps1 -Action Reset -Database test` ou `-Database e2e` cria um dump em `.local/mariadb/backups`, restaura-o em um schema provisório na mesma instância e compara os checksums de todas as tabelas. Só então recria o banco de teste, executa as migrações e aplica os seeds. O comando recusa a base de desenvolvimento. Para restaurar manualmente um dump local, crie um schema separado, conecte o cliente MariaDB indicando esse schema e execute `SOURCE caminho/para/backup.sql`.

## E-mail transacional

Para ativar confirmações e redefinição de senha, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` e `SMTP_FROM`. Sem esses valores, cadastro e recuperação retornam `503` sem criar sessão, evitando contas que não possam ser confirmadas.

Cadastro, reenvio de confirmação e solicitação de redefinição também têm limite por IP e conta (janela de 15 minutos) para reduzir abuso de e-mail/SMS. Esse limitador é mantido em memória por processo; em implantação com múltiplas instâncias, substitua-o por armazenamento compartilhado (por exemplo, Redis) para aplicar um limite único entre réplicas.

## Proxy e limite de contribuições

O limite do formulário público permite cinco solicitações por IP a cada 15 minutos por processo da API. Se a API estiver atrás de um proxy reverso, configure `TRUSTED_PROXY_IPS` com os endereços IP exatos dos proxies que você controla, separados por vírgulas. Sem essa configuração, o serviço usa o endereço da conexão e ignora `X-Forwarded-For`. Para múltiplas instâncias da API, substitua o limitador em memória por um armazenamento compartilhado antes de escalar.

## Erro P3014 ao gerar migração

`prisma migrate dev --create-only` ainda cria ou reseta um banco sombra para comparar o schema; a opção `--create-only` não remove esse requisito. Não conceda privilégio global de criação de bancos ao usuário da aplicação só para contornar o erro. A migração `20261025110000_donation_reconciliation` foi gerada por comparação offline de dois datamodels (`prisma migrate diff`) e já está versionada. Para aplicar em produção, faça backup, confira `npm run db:status` e use `npm run db:deploy`, que não cria banco sombra. O usuário ainda precisa das permissões DDL necessárias no banco de aplicação para aplicar as alterações.

## Recuperar uma migração marcada como falha (P3009)

Não execute `migrate resolve --applied` nem `--rolled-back` sem conferir o campo `logs` e o estado real das tabelas. O MariaDB pode ter confirmado parte dos comandos DDL antes da falha. Leia primeiro o erro registrado:

```sql
SELECT migration_name, logs, finished_at, rolled_back_at
FROM _prisma_migrations
WHERE migration_name = '20261025110000_donation_reconciliation';
```

Depois compare `SHOW CREATE TABLE Donation` com `prisma/schema.prisma`. Se nenhum comando da migração foi aplicado, corrija o motivo, marque-a como rolled back e execute `npm run db:deploy`. Se todos os comandos foram aplicados e verificados, marque como applied. Se houve aplicação parcial, reverta somente os objetos já criados de forma segura, faça backup e então marque como rolled back antes de tentar novamente.
