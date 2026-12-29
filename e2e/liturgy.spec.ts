import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, screenshot, test } from './support';

const path = '/liturgia-diaria';
const first = '2026-12-03';
const second = '2026-12-04';
const provider = /\/api\/liturgia\/(?:hoje|\d{4}-\d{2}-\d{2})(?:\?.*)?$/;
const readingText = '1Texto sintético de teste.\n\nSegundo parágrafo com <em>marcação literal de teste</em>.';
const extraordinaryPrayer = 'Oração extraordinária sintética usada apenas neste teste.';
const labels = { first: 'Primeira leitura', psalm: 'Salmo responsorial', gospel: 'Evangelho' };

function liturgy(date: string, { fullText = false, stale = false }: { fullText?: boolean; stale?: boolean } = {}) {
  const entry = (reference: string, type?: string) => ({
    reference,
    ...(type ? { type } : {}),
    ...(fullText ? { text: readingText } : {}),
  });
  return {
    date,
    title: `Celebração de teste ${date}`,
    color: 'Roxo',
    season: null,
    readings: [
      { key: 'primeiraLeitura', label: labels.first, items: [entry('Is 26,1-6'), entry('Is 27,1-5')] },
      { key: 'salmo', label: labels.psalm, items: [
        { ...entry('Sl 117,1-2'), ...(fullText ? { refrain: 'Refrão sintético de teste.' } : {}) },
        entry('Sl 118,1-3'),
      ] },
      { key: 'evangelho', label: labels.gospel, items: [entry('Mt 7,21-27', 'forma longa'), entry('Mt 7,21', 'forma breve')] },
      { key: 'leituraExtra', label: 'Leitura adicional', items: [entry('Rm 8,1-2')] },
    ],
    prayers: fullText ? [
      { key: 'coleta', label: 'Oração da Coleta', text: 'Coleta sintética de teste.' },
      { key: 'extra', label: 'Oração extraordinária', text: extraordinaryPrayer },
    ] : [],
    antiphons: fullText ? [{ key: 'entrada', label: 'Antífona de entrada', text: 'Antífona sintética de teste.' }] : [],
    syncedAt: `${date}T11:00:00.000Z`,
    fullText,
    stale,
    source: {
      name: 'Fonte de teste',
      url: 'https://example.invalid/liturgia',
      attribution: 'Atribuição sintética de teste.',
    },
  };
}

async function mockLiturgy(page: Page, settings: {
  today?: () => string;
  fullText?: boolean;
  stale?: boolean;
  unavailable?: () => boolean;
  missing?: string;
} = {}) {
  await page.route(provider, async (route) => {
    const selected = new URL(route.request().url()).pathname.split('/').pop()!;
    const date = selected === 'hoje' ? settings.today?.() || first : selected;
    if (settings.unavailable?.()) {
      await route.fulfill({ status: 429, json: { error: 'Limite de teste.', code: 'LITURGY_UNAVAILABLE' } });
      return;
    }
    if (date === settings.missing) {
      await route.fulfill({ status: 404, json: { error: 'Data de teste indisponível.', code: 'LITURGY_NOT_FOUND' } });
      return;
    }
    await route.fulfill({ json: liturgy(date, settings) });
  });
}

const titleFor = (page: Page, date: string) => page.getByText(`Celebração de teste ${date}`, { exact: true });
const datePicker = (page: Page) => page.getByLabel('Escolher data', { exact: true });

async function dismissCookies(page: Page) {
  const reject = page.getByRole('button', { name: /Recusar/ });
  if (await reject.isVisible()) await reject.click();
}

test('liturgia exibe referências, alterna datas e copia o link da data consultada', async ({ page, context }) => {
  await page.clock.install({ time: new Date('2026-12-03T15:00:00Z') });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockLiturgy(page);
  await page.goto(path);
  await dismissCookies(page);
  const navigation = page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(navigation.getByRole('link', { name: 'Liturgia Diária', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Liturgia Diária', level: 1 })).toBeVisible();
  await expect(titleFor(page, first)).toBeVisible();
  await expect(page.locator('.liturgy-selected-date time')).toHaveAttribute('datetime', first);
  await expect(page.getByText(/Cor litúrgica: Roxo/i)).toBeVisible();
  await expect(page.getByText('Is 26,1-6', { exact: true })).toBeVisible();
  await expect(page.getByText('Is 27,1-5', { exact: true })).toBeVisible();
  await expect(page.getByText('Sl 117,1-2', { exact: true })).toBeVisible();
  await expect(page.getByText('Sl 118,1-3', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Referências bíblicas' }).getByRole('link', { name: 'Rm 8,1-2' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /segunda leitura|^orações$|^antífonas$/i })).toHaveCount(0);
  await expect(page.getByText('Consulte os textos na fonte oficial.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Consultar na CNBB' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Dia anterior' }).click();
  await expect(titleFor(page, '2026-12-02')).toBeVisible();
  await expect(page).toHaveURL(/data=2026-12-02/);
  await page.getByRole('button', { name: 'Próximo dia' }).click();
  await expect(titleFor(page, first)).toBeVisible();
  await page.getByText('Ir para data', { exact: true }).click();
  await datePicker(page).fill(second);
  await expect(titleFor(page, second)).toBeVisible();
  await expect(page).toHaveURL(/data=2026-12-04/);
  await expect(page).toHaveTitle(/Liturgia Diária de 04\/12\/2026/);
  await page.getByText('Compartilhar', { exact: true }).click();
  await page.getByRole('button', { name: 'Copiar link' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('/liturgia-diaria?data=2026-12-04');
  await page.getByRole('button', { name: 'Ir para hoje', exact: true }).click();
  await expect(titleFor(page, first)).toBeVisible();
  await expect(datePicker(page)).toHaveValue(first);
  await expect(page).toHaveTitle(/^Liturgia Diária \|/);
  await page.goto(`${path}?data=2026-02-30`);
  await expect(page.getByRole('alert')).toContainText(/data.*inválida/i);
  await expect(titleFor(page, first)).toHaveCount(0);
  await page.getByRole('button', { name: 'Ir para hoje', exact: true }).click();
  await expect(titleFor(page, first)).toBeVisible();
});

test('calendário consulta só o dia escolhido e preserva tamanho e data no leitor', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T15:00:00Z') });
  await mockLiturgy(page, { fullText: true, missing: second });
  const queries: string[] = [];
  page.on('request', (request) => {
    if (provider.test(request.url())) queries.push(request.url());
  });
  await page.goto(path);
  await dismissCookies(page);
  await expect(titleFor(page, first)).toBeVisible();
  const day = (name: RegExp) => page.getByRole('button', { name });
  await expect(day(/, 3 de dezembro de 2026$/)).toHaveAttribute('aria-current', 'date');
  await expect(day(/, 3 de dezembro de 2026$/)).toHaveAttribute('aria-pressed', 'true');
  const initialRequests = queries.length;
  await page.locator('.liturgy-calendar__jump summary').click();
  const year = page.getByRole('combobox', { name: 'Ano', exact: true });
  const month = page.getByRole('combobox', { name: 'Mês', exact: true });
  await year.selectOption('2025');
  await expect(page.getByRole('group', { name: 'dezembro de 2025' })).toBeVisible();
  await year.selectOption('2026');
  await month.selectOption('11');
  await expect(page.getByRole('group', { name: 'novembro de 2026' })).toBeVisible();
  await month.selectOption('12');
  await page.locator('.liturgy-calendar__jump summary').click();
  await day(/próximo mês/i).click();
  await expect(page.getByRole('group', { name: 'janeiro de 2027' })).toBeVisible();
  await day(/mês anterior/i).click();
  expect(queries).toHaveLength(initialRequests);
  await day(/, 4 de dezembro de 2026$/).click();
  await expect(page.getByRole('alert')).toContainText('ainda não disponibilizou');
  await expect(day(/, 4 de dezembro de 2026, indisponível/)).toBeVisible();
  await day(/, 2 de dezembro de 2026$/).focus();
  await page.keyboard.press('Enter');
  await expect(titleFor(page, '2026-12-02')).toBeVisible();
  await expect(page).toHaveURL(/data=2026-12-02$/);
  const article = page.locator('.liturgy-article');
  const defaultSize = await article.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
  await day(/aumentar tamanho do texto/i).click();
  await expect.poll(() => article.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThan(defaultSize);
  await page.reload();
  await expect(article).toHaveAttribute('data-font', '2');
  await expect(day(/, 2 de dezembro de 2026$/)).toHaveAttribute('aria-pressed', 'true');
  await day(/restaurar tamanho padrão/i).click();
  await day(/diminuir tamanho/i).click();
  await expect(article).toHaveAttribute('data-font', '0');
  await page.getByRole('navigation', { name: 'Referências bíblicas' }).getByRole('link', { name: /Mt 7,21/ }).click();
  await expect(page.getByRole('heading', { name: 'Evangelho', exact: true })).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'Seções da liturgia' }).getByRole('link', { name: 'Evangelho' })).toHaveAttribute('aria-current', 'location');
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(page.locator('.liturgy-calendar__grid')).toBeHidden();
  await page.getByText('Calendário litúrgico', { exact: true }).click();
  await expect(page.locator('.liturgy-calendar__grid')).toBeVisible();
  await day(/^ir para hoje$/i).click();
  await expect(titleFor(page, first)).toBeVisible();
});

test('liturgia segue a meia-noite da Bahia somente no modo Hoje', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ timezoneId: 'UTC', baseURL });
  try {
    const page = await context.newPage();
    await page.clock.install({ time: new Date('2026-12-04T02:55:00Z') });
    let today = first;
    await mockLiturgy(page, { today: () => today });
    await page.goto(path);
    await expect(titleFor(page, first)).toBeVisible();
    today = second;
    const browserTime = await page.evaluate(() => Date.now());
    await page.clock.fastForward(Date.parse('2026-12-04T03:00:02Z') - browserTime);
    await expect(titleFor(page, second)).toBeVisible();
    await expect(titleFor(page, first)).toHaveCount(0);
    await page.getByRole('button', { name: 'Dia anterior' }).click();
    await expect(titleFor(page, first)).toBeVisible();
    await expect(page).toHaveURL(/data=2026-12-03/);
    today = '2026-12-05';
    await page.clock.fastForward(24 * 60 * 60 * 1000);
    await expect(titleFor(page, first)).toBeVisible();
    await page.getByRole('button', { name: 'Ir para hoje', exact: true }).click();
    await expect(titleFor(page, today)).toBeVisible();
  } finally {
    await context.close();
  }
});

test('liturgia indisponível mantém a página inicial usável e recupera a mesma data', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T15:00:00Z') });
  let unavailable = true;
  await mockLiturgy(page, { unavailable: () => unavailable, missing: second });
  await page.goto('/');
  await dismissCookies(page);
  await expect(page.getByRole('heading', { name: /Paróquia Santa Dulce/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Missas e encontros/ })).toBeVisible();
  const open = page.getByRole('link', { name: 'Acompanhar a liturgia de hoje' });
  await expect(open).toBeVisible();
  await open.click();
  await expect(page.getByText('Não foi possível carregar a liturgia desta data. Tente novamente em instantes.', { exact: true })).toBeVisible();
  await expect(titleFor(page, first)).toHaveCount(0);
  unavailable = false;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(titleFor(page, first)).toBeVisible();
  await page.getByText('Ir para data', { exact: true }).click();
  await datePicker(page).fill(second);
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  await expect(titleFor(page, first)).toHaveCount(0);
  await expect(datePicker(page)).toHaveValue(second);
  await page.goto('/');
  await expect(titleFor(page, first)).toBeVisible();
  await expect(page.getByText('Mt 7,21-27')).toBeVisible();
  await expect(page.getByText(readingText)).toHaveCount(0);
});

test('liturgia com reprodução autorizada mantém formas, salmo, orações e antífonas na impressão', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T15:00:00Z') });
  await mockLiturgy(page, { fullText: true, stale: true });
  await page.goto(`${path}?data=${first}`);
  await dismissCookies(page);
  await expect(page.getByText('Exibindo a última versão sincronizada desta data.', { exact: false })).toBeVisible();
  await expect(page.getByText('Refrão sintético de teste.')).toBeVisible();
  await expect(page.getByText('forma longa', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('forma breve', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Orações', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Antífonas', exact: true })).toBeVisible();
  await expect(page.getByText(extraordinaryPrayer)).toBeVisible();
  await expect(page.getByText('Antífona sintética de teste.')).toBeVisible();
  await expect(page.getByText(readingText).first()).toBeVisible();
  await expect(page.getByText(readingText).first()).toHaveText(readingText);
  await expect(page.locator('[data-reading="evangelho"] sup').first()).toHaveText('1');
  await expect(page.locator('main').locator('em', { hasText: 'marcação literal de teste' })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Seções da liturgia' }).getByRole('link', { name: 'Orações' }).click();
  await expect(page).toHaveURL(/data=2026-12-03#liturgy-prayers$/);
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Liturgia Diária' }).click();
  await expect(page).toHaveURL(/data=2026-12-03$/);
  await expect(datePicker(page)).toHaveValue(first);
  await expect(page.getByRole('button', { name: 'Imprimir', exact: true })).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Dia anterior' })).toBeHidden();
  await expect(page.getByText(extraordinaryPrayer)).toBeVisible();
  await expect(page.getByText('Atribuição sintética de teste.', { exact: false })).toBeVisible();
});

test('liturgia mantém contexto de data na agenda e oferece acesso na comunidade', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T15:00:00Z') });
  await mockLiturgy(page);
  const event = { id: 'mass-test', title: 'Missa de teste noturna', celebrant: 'Equipe de teste', kind: 'MASS', startsAt: '2026-12-04T02:40:00.000Z', notes: null, location: null };
  await page.route('**/api/agenda?*', (route) => route.fulfill({ json: [event] }));
  await page.route('**/api/communities/capela-qa', (route) => route.fulfill({ json: {
    name: 'Capela sintética de teste', slug: 'capela-qa', type: 'CHAPEL', summary: null, images: [], schedules: [], events: [event],
  } }));
  await page.goto('/agenda?month=2026-12');
  await dismissCookies(page);
  await expect(page.getByRole('heading', { name: event.title })).toBeVisible();
  const contextLinks = () => page.getByRole('link', { name: 'Consultar a liturgia desta data' });
  await expect(contextLinks().first()).toHaveAttribute('href', /\/liturgia-diaria\?data=2026-12-03$/);
  await contextLinks().first().click();
  await expect(titleFor(page, first)).toBeVisible();
  await page.goto('/comunidades/capela-qa');
  await expect(page.getByRole('heading', { name: 'Capela sintética de teste', level: 1 })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Liturgia de hoje', exact: true })).toHaveAttribute('href', path);
  await expect(contextLinks().first()).toHaveAttribute('href', /\/liturgia-diaria\?data=2026-12-03$/);
});

test('liturgia em texto integral não excede a largura e tem navegação por teclado e axe', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T15:00:00Z') });
  await mockLiturgy(page, { fullText: true });
  await page.goto(path);
  await dismissCookies(page);
  await expect(titleFor(page, first)).toBeVisible();
  const widths = [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole('button', { name: 'Dia anterior' })).toBeVisible();
    await expect(page.getByText(extraordinaryPrayer)).toBeVisible();
    if ((width === 390 || width === 1366) && process.env.E2E_EVIDENCE_DIR) {
      await screenshot(page, `liturgia-${width}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const previous = page.getByRole('button', { name: 'Dia anterior' });
  await previous.focus();
  await expect(previous).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(titleFor(page, '2026-12-02')).toBeVisible();
  await page.getByText('Calendário litúrgico', { exact: true }).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});
