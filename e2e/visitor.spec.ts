import AxeBuilder from '@axe-core/playwright';
import { accounts, api, expect, login, screenshot, test } from './support';

const accessibilityTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test('visitante navega pela paróquia, agenda, páginas legais e histórico', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Santa Dulce dos Pobres');
  await page.getByRole('button', { name: /Recusar/ }).click();
  await expect(page.locator('.cookie-banner')).toHaveCount(0);
  await page.getByRole('link', { name: 'A paróquia', exact: true }).click();
  await expect(page).toHaveURL(/#comunidade$/);
  await page.getByRole('link', { name: 'Dízimo e doações' }).click();
  await expect(page).toHaveURL(/#contribua$/);
  await page.getByRole('link', { name: 'Agenda do mês', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Missa de Exemplo' })).toBeVisible();
  await expect(page.getByText('Encontro em Rascunho')).toHaveCount(0);
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(page.getByText('Nenhum encontro publicado')).toBeVisible();
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.getByRole('heading', { name: 'Missa de Exemplo' })).toBeVisible();

  const legalNav = page.getByRole('navigation', { name: 'Informações legais' });
  for (const [link, title, path] of [
    ['Privacidade', 'Política de Privacidade', '/privacidade'],
    ['Termos de uso', 'Termos de Uso', '/termos-de-uso'],
    ['Contribuições e reembolsos', 'Contribuições, cancelamentos e reembolsos', '/contribuicoes-e-reembolsos'],
    ['Cookies', 'Cookies e preferências', '/cookies'],
  ]) {
    await legalNav.getByRole('link', { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(path + '$'));
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/contribuicoes-e-reembolsos$/);
  await page.goForward();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Cookies e preferências' })).toBeVisible();
  await expect(page.locator('.cookie-banner')).toHaveCount(0);
  await legalNav.getByRole('button', { name: 'Preferências de cookies' }).click();
  await page.getByRole('button', { name: 'Aceitar', exact: true }).click();
  await expect(page.locator('.cookie-banner')).toHaveCount(0);
});

test('visitante encontra página inexistente e recebe 401 nas APIs privadas', async ({ page, request }) => {
  await page.goto('/pagina-que-nao-existe');
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar ao início', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/fiel');
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  await page.goto('/secretaria');
  await expect(page.getByRole('heading', { name: 'Secretaria paroquial' })).toBeVisible();
  for (const path of ['/me', '/me/export', '/member/donations', '/admin/agenda', '/admin/users', '/admin/audit-logs', '/admin/donations']) {
    expect((await request.get(`${api}/api${path}`)).status()).toBe(401);
  }
  expect((await request.get(`${api}/api/pagina-inexistente`)).status()).toBe(404);
});

test('agenda mostra uma falha de conexão e volta a funcionar após nova tentativa', async ({ page, context }) => {
  await page.goto('/agenda');
  await expect(page.getByRole('heading', { name: 'Missa de Exemplo' })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(page.getByRole('alert')).toContainText('Não foi possível carregar a agenda');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByText('Nenhum encontro publicado')).toBeVisible();
});

test('agenda apresenta erro recuperável se a resposta não for uma lista de eventos', async ({ page }) => {
  await page.route('**/api/agenda?*', (route) => route.fulfill({ json: { items: [] } }));
  await page.goto('/agenda');
  await expect(page.getByRole('alert')).toContainText('Não foi possível carregar a agenda');
  await page.unrouteAll({ behavior: 'wait' });
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('heading', { name: 'Missa de Exemplo' })).toBeVisible();
});

test('agenda destaca apenas o próximo horário e atualiza a marca ao passar a hora', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-02-10T16:00:00Z') });
  await page.route(/\/api\/agenda\?month=2027-02$/, (route) => route.fulfill({
    json: [
      { id: 'later', title: 'Evento de teste mais tarde', celebrant: 'Celebrante de teste', startsAt: '2027-02-10T16:30:00Z' },
      { id: 'past', title: 'Evento de teste encerrado', celebrant: 'Celebrante de teste', startsAt: '2027-02-10T15:00:00Z' },
      { id: 'next', title: 'Evento de teste iminente', celebrant: 'Celebrante de teste', startsAt: '2027-02-10T16:01:00Z' },
    ],
  }));
  await page.goto('/agenda?month=2027-02');
  const schedule = page.locator('.agenda-event');
  const mark = page.locator('.agenda-event').filter({ hasText: 'Próximo evento' });
  await expect(schedule).toHaveCount(3);
  await expect(schedule.first()).toContainText('Evento de teste encerrado');
  await expect(mark).toHaveCount(1);
  await expect(mark).toContainText('Evento de teste iminente');
  await expect(mark).toContainText('13:01');
  await page.clock.fastForward(62_000);
  await expect(mark).toHaveCount(1);
  await expect(mark).toContainText('Evento de teste mais tarde');
});

test('contribuição pública aceita dados válidos e gera instruções Pix fictícias', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: /Recusar/ }).click();
  const form = page.locator('#contribua');
  await form.getByLabel('Nome', { exact: true }).fill('Visitante E2E');
  await form.getByLabel('Tipo de contribuição').selectOption('DONATION');
  await form.getByLabel('Contato para retorno').selectOption('telefone');
  await expect(form.getByRole('textbox', { name: 'WhatsApp ou telefone' })).toBeVisible();
  await form.getByLabel('Contato para retorno').selectOption('email');
  await form.getByRole('textbox', { name: 'E-mail', exact: true }).fill('visitante-e2e@example.test');
  await form.getByLabel('Valor da contribuição').fill('4.99');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Gerar instruções Pix' }).click();
  expect(await form.getByLabel('Valor da contribuição').evaluate((input) => (input as HTMLInputElement).validity.rangeUnderflow)).toBe(true);
  await form.getByLabel('Valor da contribuição').fill('27.34');
  const saved = page.waitForResponse((response) => response.url().endsWith('/donations/pix') && response.request().method() === 'POST');
  await form.getByRole('button', { name: 'Gerar instruções Pix' }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  expect((await response.json()).donation).toMatchObject({ status: 'PENDING', amount: 27.34, kind: 'DONATION' });
  await expect(form.getByText('pix@example.invalid', { exact: true })).toBeVisible();
  await form.getByRole('button', { name: 'Copiar chave Pix' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pix@example.invalid');
  await form.getByRole('button', { name: 'Registrar outra contribuição' }).click();
  await expect(form.getByRole('button', { name: 'Gerar instruções Pix' })).toBeVisible();
});

const widths = [320, 360, 390, 768, 1024, 1366, 1440, 1920];
for (const width of widths) {
  test(`largura ${width}px mantém a navegação pública utilizável`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const [label, path] of [['inicio', '/'], ['agenda', '/agenda'], ['login-fiel', '/fiel'], ['login-secretaria', '/secretaria'], ['privacidade', '/privacidade'], ['404', '/nao-existe']]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if ((width === 390 || width === 1366) && process.env.E2E_EVIDENCE_DIR) {
        const rejectCookies = page.getByRole('button', { name: /Recusar/ });
        if (await rejectCookies.isVisible()) await rejectCookies.click();
        await screenshot(page, `${label}-${width}`);
      }
    }
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Abrir menu' });
    if (await menu.isVisible()) {
      const trigger = await menu.boundingBox();
      expect(trigger?.x).toBeGreaterThanOrEqual(0);
      expect((trigger?.x ?? width) + (trigger?.width ?? width)).toBeLessThanOrEqual(width);
      await menu.click();
      await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
    }
  });
}

test('portais autenticados preservam os controles e as tabelas nas larguras solicitadas', async ({ page }) => {
  const checkWidths = async (name: string, accountButton: string | RegExp) => {
    for (const width of widths) {
      await test.step(`${name} a ${width}px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        await expect(page.getByRole('table')).toBeVisible();
        await expect(page.getByRole('button', { name: accountButton, exact: true })).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if ((width === 390 || width === 1366) && process.env.E2E_EVIDENCE_DIR) await screenshot(page, `${name}-${width}`);
      });
    }
  };
  await login(page, accounts.secretary, '/secretaria');
  await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
  if (process.env.E2E_EVIDENCE_DIR) {
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      await screenshot(page, `secretaria-${width}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const menu = page.getByRole('button', { name: 'Abrir menu da secretaria' });
  await menu.click();
  const nav = page.getByRole('dialog', { name: 'Navegação da secretaria' });
  await expect(nav).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(nav).toHaveCount(0);
  await expect(menu).toBeFocused();
  await menu.click();
  await nav.getByRole('button', { name: 'Contribuições', exact: true }).click();
  await expect(nav).toHaveCount(0);
  await checkWidths('conciliação', /Menu da conta/);
  await page.getByRole('button', { name: /Menu da conta/ }).click();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Secretaria paroquial' })).toBeVisible();
  await login(page, accounts.member);
  await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
  await checkWidths('fiel', 'Sair');
});

test('menu público é navegável pelo teclado e restaura o foco ao fechar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const skip = page.getByRole('link', { name: 'Pular para o conteúdo' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  const menu = page.getByRole('button', { name: /^(Abrir|Fechar) menu$/ });
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(nav).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(nav.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeFocused();
  await expect(nav).toHaveCount(0);

  await page.keyboard.press('Space');
  const agenda = nav.getByRole('link', { name: /^Agenda(?: do mês)?$/i });
  await agenda.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/agenda$/);
  await expect(page.getByRole('main')).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test.describe('navegação pública por toque', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 } });

  test('abre e fecha o menu e acessa o portal do fiel com alvos tocáveis', async ({ page }) => {
    await page.goto('/');
    const menu = page.getByRole('button', { name: /^(Abrir|Fechar) menu$/ });
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    const menuBounds = await menu.boundingBox();
    expect(menuBounds?.height).toBeGreaterThanOrEqual(44);
    expect(menuBounds?.width).toBeGreaterThanOrEqual(44);
    await menu.tap();
    await expect(nav).toBeVisible();
    await menu.tap();
    await expect(nav).toHaveCount(0);
    await menu.tap();
    const portal = nav.getByRole('link', { name: 'Área do fiel' });
    await expect(portal).toBeVisible();
    expect((await portal.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await portal.tap();
    await expect(page).toHaveURL(/\/fiel$/);
    await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  });
});

test('conteúdo público reflui nas larguras equivalentes a 200% e 400% de zoom', async ({ page }) => {
  const desktop = { width: 1280, height: 960 };
  for (const zoom of [2, 4]) {
    const width = desktop.width / zoom;
    await test.step(`${zoom * 100}% em ${width}px de largura CSS`, async () => {
      await page.setViewportSize({ width, height: desktop.height / zoom });
      for (const path of ['/', '/agenda', '/privacidade', '/fiel']) {
        await page.goto(path);
        const title = page.getByRole('heading', { level: 1 }).first();
        await expect(title).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        const headingBounds = await title.boundingBox();
        expect(headingBounds?.x, `${path} deve começar dentro da área visível`).toBeGreaterThanOrEqual(0);
        expect((headingBounds?.x ?? width) + (headingBounds?.width ?? width), `${path} deve caber na largura disponível`).toBeLessThanOrEqual(width + 1);
      }
    });
  }
});

test('páginas públicas e logins passam pela verificação automática de acessibilidade', async ({ page }) => {
  for (const path of ['/', '/agenda', '/fiel', '/secretaria', '/privacidade', '/termos-de-uso', '/contribuicoes-e-reembolsos', '/cookies', '/nao-existe']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(accessibilityTags).analyze();
    expect.soft(violations.map(({ id, nodes }) => ({ id, elements: nodes.map(({ target }) => target) })), path).toEqual([]);
  }
});

test('painéis autenticados passam pela verificação automática de acessibilidade', async ({ page }) => {
  const audit = async (name: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(accessibilityTags).analyze();
    expect.soft(violations.map(({ id, nodes }) => ({ id, elements: nodes.map(({ target }) => target) })), name).toEqual([]);
  };
  await login(page, accounts.member);
  await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
  await audit('fiel');
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  await login(page, accounts.admin, '/secretaria');
  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Eventos cadastrados' })).toBeVisible();
  await audit('agenda da secretaria');
  await page.getByRole('button', { name: 'Contribuições', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await audit('conciliação');
});

test.describe('recuperação de arquivo do portal', () => {
  test.use({ blockedPortalAsset: true });

  test('mostra uma tela de recuperação quando o módulo do painel falha e recarrega a sessão', async ({ page }) => {
    const portalModule = /\/MemberPortal[.-][^/?]*\.?(jsx|js)(?:\?|$)/;
    let intercepted = false;
    await page.route(portalModule, async (route) => {
      intercepted = true;
      await route.abort('aborted');
    });
    await login(page, accounts.member);
    await expect(page.getByRole('heading', { name: 'Painel indisponível' })).toBeVisible();
    expect(intercepted).toBe(true);
    await page.unroute(portalModule);
    await page.getByRole('button', { name: 'Recarregar página' }).click();
    await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
  });
});
