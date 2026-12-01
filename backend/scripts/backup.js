import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL não configurada.');
const url = new URL(databaseUrl);
const schema = decodeURIComponent(url.pathname.slice(1));
if (url.protocol !== 'mysql:' || !url.hostname || !url.username || !/^[\w$][\w$-]{0,63}$/.test(schema)) {
  throw new Error('DATABASE_URL deve apontar para um banco MySQL/MariaDB válido.');
}
const backupDir = path.resolve(process.env.BACKUP_DIR || 'backups');
await mkdir(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const destination = path.join(backupDir, `paroquia-${stamp}-${randomUUID()}.sql`);
const temporary = `${destination}.partial`;
const dump = spawn(process.env.MYSQLDUMP_BIN || 'mysqldump', [
  `--host=${url.hostname.replace(/^\[|\]$/g, '')}`,
  `--port=${url.port || 3306}`,
  `--user=${decodeURIComponent(url.username)}`,
  '--single-transaction', '--routines', '--events', schema,
], {
  env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) },
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});

let stderr = '';
dump.stderr.setEncoding('utf8');
dump.stderr.on('data', (chunk) => { stderr = `${stderr}${chunk}`.slice(0, 2000); });
const completion = once(dump, 'close');
const write = pipeline(dump.stdout, createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));

try {
  const [[code]] = await Promise.all([completion, write]);
  if (code !== 0) throw new Error(stderr.trim() || `mysqldump encerrou com código ${code}.`);
  if (!(await stat(temporary)).size) throw new Error('O utilitário retornou um backup vazio.');
  await rename(temporary, destination);
  console.log(`Backup criado: ${destination}`);
} catch (error) {
  dump.kill();
  await Promise.allSettled([completion, write]);
  await unlink(temporary).catch((cleanupError) => {
    if (cleanupError.code !== 'ENOENT') throw cleanupError;
  });
  throw error;
}
