import { expect, test as base } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

export const api = 'http://127.0.0.1:33080';
export const fixturePassword = 'ContaLocal@2026';
export const accounts = {
  admin: 'admin@example.test',
  secretary: 'secretaria@example.test',
  member: 'fiel@example.test',
  other: 'outro.fiel@example.test',
};

export const test = base.extend<{ monitorBrowser: void; blockedPortalAsset: boolean }>({
  blockedPortalAsset: false,
  monitorBrowser: [async ({ page, context, request, blockedPortalAsset }, use, info) => {
    const reset = await request.post(`${api}/__e2e/reset-auth-window`);
    expect(reset.status()).toBe(204);
    const unexpected: string[] = [];
    const responses: string[] = [];
    function watch(tab: Page) {
      const expectedModuleError = (message: string) => blockedPortalAsset && /Failed to fetch dynamically imported module: .*\/MemberPortal[.-]/.test(message);
      tab.on('pageerror', (error) => { if (!expectedModuleError(error.message)) unexpected.push(error.message); });
      tab.on('console', (message) => {
        if (message.type() !== 'error') return;
        const line = message.text();
        if (expectedModuleError(line)) return;
        if (/^Failed to load resource: (the server responded with a status of 4\d\d|net::ERR_(ABORTED|INTERNET_DISCONNECTED))/.test(line)) return;
        unexpected.push(line);
      });
      tab.on('response', (response) => {
        const status = response.status();
        if (status >= 400) responses.push(`${status} ${response.request().method()} ${response.url()}`);
        if (status >= 500) unexpected.push(`${status} ${response.request().method()} ${response.url()}`);
      });
      tab.on('requestfailed', (request) => {
        const reason = request.failure()?.errorText || '';
        if (!/ERR_(ABORTED|INTERNET_DISCONNECTED)/.test(reason)) unexpected.push(`${reason} ${request.url()}`);
      });
    }
    watch(page);
    context.on('page', watch);
    await use();
    await info.attach('rede-e-console', { body: JSON.stringify({ unexpected, responses }), contentType: 'application/json' });
    expect(unexpected).toEqual([]);
  }, { auto: true }],
});

export { expect };

export async function screenshot(page: Page, name: string) {
  const directory = `${process.env.E2E_EVIDENCE_DIR || '.local/auditoria'}/depois`;
  await mkdir(directory, { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: `${directory}/${name}.png`, fullPage: true, animations: 'disabled' });
}

export async function login(page: Page, email: string, route = '/fiel', password = fixturePassword) {
  await page.goto(route);
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: route === '/secretaria' ? /Entrar/ : /Acessar meu portal/ }).click();
}

export async function sessionHeaders(page: Page) {
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem('paroquia_session') || '{}').token);
  if (typeof token !== 'string' || !token) throw new Error('A sessão do navegador precisa estar autenticada.');
  return { Authorization: `Bearer ${token}` };
}

export async function apiToken(request: APIRequestContext, email: string) {
  const response = await request.post(`${api}/api/login`, { data: { email, senha: fixturePassword } });
  expect(response.ok()).toBeTruthy();
  const { token } = await response.json();
  return String(token);
}

export async function lastCode(request: APIRequestContext, to: string, count: number) {
  const url = `${api}/__e2e/messages?to=${encodeURIComponent(to)}`;
  await expect.poll(async () => (await (await request.get(url)).json()).length).toBe(count);
  const codes: string[] = await (await request.get(url)).json();
  return codes[count - 1];
}
