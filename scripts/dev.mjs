import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const isolated = !process.argv.includes('--configured');
if (!isolated && process.argv.includes('--local')) throw new Error('Escolha apenas --local ou --configured.');
const frontendPort = 5173;
const cwd = (directory) => fileURLToPath(new URL(`../${directory}/`, import.meta.url));
const backendFile = isolated ? '../.local/mariadb/dev.env' : '../backend/.env';
let backendEnvironment = {};
try {
  backendEnvironment = parseEnv(await readFile(new URL(backendFile, import.meta.url), 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  if (isolated) throw new Error('Banco local ainda não preparado. Execute: pwsh -NoProfile -File scripts/local-db.ps1 -Action Prepare -Database dev', { cause: error });
}

if (isolated) {
  const localDatabase = new URL(backendEnvironment.DATABASE_URL);
  if (localDatabase.protocol !== 'mysql:' || localDatabase.hostname !== '127.0.0.1' || localDatabase.port !== '33307' || localDatabase.pathname !== '/paroquia_dev') {
    throw new Error('dev:local requer a base paroquia_dev na instância isolada 127.0.0.1:33307.');
  }
  if (!backendEnvironment.PIX_KEY?.endsWith('.invalid')) throw new Error('dev:local requer uma chave Pix fictícia.');
}
const apiPort = Number((isolated ? backendEnvironment.PORT : process.env.PORT || backendEnvironment.PORT) || 3000);
if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) throw new Error('PORT deve ser um número entre 1 e 65535.');
const developmentEnv = { ...process.env, ...backendEnvironment, HOST: '127.0.0.1', NODE_ENV: 'development' };
for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMS_WEBHOOK_URL', 'SMS_WEBHOOK_TOKEN']) {
  developmentEnv[key] = backendEnvironment[key] || '';
}

async function resolvePowerShell() {
  const candidates = [
    process.env.PWSH_PATH,
    'pwsh',
    process.env.ProgramW6432 ? `${process.env.ProgramW6432}/PowerShell/7/pwsh.exe` : null,
    process.env.ProgramFiles ? `${process.env.ProgramFiles}/PowerShell/7/pwsh.exe` : null,
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}/Programs/PowerShell/7/pwsh.exe` : null,
    process.env.USERPROFILE ? `${process.env.USERPROFILE}/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe` : null,
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate === 'pwsh') {
      try {
        await new Promise((resolve, reject) => {
          const probe = spawn(candidate, ['-NoProfile', '-Command', 'exit 0']);
          probe.once('error', reject);
          probe.once('exit', (code) => code === 0 ? resolve() : reject(new Error(`pwsh exited with ${code}`)));
        });
        return candidate;
      } catch { continue; }
    }
    try { await access(candidate); return candidate; } catch { /* try next candidate */ }
  }
  throw new Error('PowerShell 7 não foi encontrado. Instale-o ou defina PWSH_PATH apontando para pwsh.exe.');
}

function isListening(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    const finish = (listening) => {
      socket.destroy();
      resolve(listening);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(1000, () => finish(false));
  });
}

async function isProjectApi(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
    const data = await response.json();
    return data?.status === 'ok' || data?.status === 'degraded';
  } catch {
    return false;
  }
}

async function isProjectFrontend(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return false;
    const html = await response.text();
    return html.includes('/src/main.jsx') || html.includes('/@vite/client');
  } catch {
    return false;
  }
}

function startService(name, args, env) {
  const child = spawn(process.execPath, args, { cwd: cwd(name), stdio: 'inherit', env });
  child.on('error', (error) => {
    console.error(`[${name}] não foi possível iniciar: ${error.message}`);
    stop(1);
  });
  return child;
}

const children = [];
const [apiListening, frontendListening] = await Promise.all([isListening(apiPort), isListening(frontendPort)]);
if (isolated && (apiListening || frontendListening)) {
  throw new Error(`Para iniciar o ambiente isolado, libere as portas ${apiPort} e ${frontendPort}.`);
}

if (isolated && !await isListening(33307)) {
  const databaseScript = fileURLToPath(new URL('./local-db.ps1', import.meta.url));
  const powerShell = await resolvePowerShell();
  await new Promise((resolve, reject) => {
    const database = spawn(powerShell, ['-NoProfile', '-File', databaseScript, '-Action', 'Start'], { stdio: 'inherit' });
    database.once('error', (error) => reject(new Error(`Não foi possível iniciar o MariaDB local pelo PowerShell 7 (${powerShell}).`, { cause: error })));
    database.once('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error('O MariaDB local não iniciou. Consulte .local/mariadb/mariadb.log.'));
    });
  });
}

if (apiListening) {
  if (await isProjectApi(apiPort)) console.log(`[backend] API já ativa em http://localhost:${apiPort}; reutilizando a instância existente.`);
  else throw new Error(`A porta ${apiPort} está ocupada por outro serviço.`);
}
if (frontendListening) {
  if (await isProjectFrontend(frontendPort)) console.log(`[frontend] Vite já ativo em http://localhost:${frontendPort}; reutilizando a instância existente.`);
  else throw new Error(`A porta ${frontendPort} está ocupada por outro serviço.`);
}

if (!apiListening) {
  const args = isolated ? ['server.js'] : ['--watch', '--env-file-if-exists=.env', 'server.js'];
  children.push(startService('backend', args, isolated ? developmentEnv : process.env));
}
if (!frontendListening) {
  const env = { ...process.env, PAROQUIA_API_PORT: String(apiPort) };
  if (isolated) env.VITE_API_URL = '/api';
  children.push(startService('frontend', ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1'], env));
}

if (children.length === 0) process.exit(0);

let stopping = false;
const stop = (exitCode = 0) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill('SIGTERM');
  process.exitCode = exitCode;
};

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop());
for (const child of children) child.on('exit', (code, signal) => {
  if (!stopping) {
    console.error(`Um serviço de desenvolvimento foi encerrado inesperadamente (${signal || `código ${code}`}).`);
    stop(code || 1);
  }
});
