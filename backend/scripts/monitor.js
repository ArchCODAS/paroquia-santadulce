import { prisma } from '../src/db.js';

const healthUrl = process.env.HEALTHCHECK_URL;
const [dbResult, apiResult] = await Promise.allSettled([
  prisma.$queryRaw`SELECT 1`,
  healthUrl ? fetch(healthUrl, { signal: AbortSignal.timeout(5000) }) : undefined,
]);
const database = dbResult.status === 'fulfilled' ? 'connected' : 'unavailable';
let api = 'not-checked';
if (healthUrl) api = apiResult.status === 'fulfilled' && apiResult.value.ok ? 'reachable' : 'unavailable';
const ok = database === 'connected' && api !== 'unavailable';
const report = JSON.stringify({ status: ok ? 'ok' : 'degraded', database, api, checkedAt: new Date().toISOString() });
if (ok) console.log(report);
else console.error(report);
process.exitCode = ok ? 0 : 1;
await prisma.$disconnect();
