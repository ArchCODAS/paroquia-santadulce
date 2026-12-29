import AxeBuilder from '@axe-core/playwright';
import { accounts, api, expect, login, screenshot, sessionHeaders, test } from './support';

const matrix = '[E2E] Matriz de comunidades';
const slug = 'e2e-matriz-comunidades';
const chapel = '[E2E] Capela de comunidades';
const chapelSlug = 'e2e-capela-comunidades';
const celebration = '[E2E] Missa do módulo de comunidades';
const nextDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + 3 * 86_400_000));

test('secretaria gerencia comunidades, horários e vínculos nas páginas públicas', async ({ page, context, request }) => {
  test.setTimeout(100_000);
  const visitor = await context.newPage();
  await login(page, accounts.admin, '/secretaria');
  await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
  const headers = await sessionHeaders(page);
  await page.getByRole('button', { name: 'Comunidades', exact: true }).click();
  await page.getByRole('button', { name: 'Nova comunidade' }).click();
  let editor = page.getByRole('dialog', { name: 'Nova comunidade' });
  await editor.getByLabel('Nome da comunidade').fill(matrix);
  await editor.getByLabel('Slug público').fill(slug);
  await editor.getByLabel('Tipo de local').selectOption('MATRIX');
  await editor.getByLabel('Descrição resumida').fill('Apresentação de teste para o módulo de comunidades.');
  await editor.getByLabel('Logradouro').fill('Rua de Teste');
  await editor.getByLabel('Número', { exact: true }).fill('10');
  await editor.getByLabel('Bairro').fill('Centro');
  await editor.getByLabel('Cidade').fill('São Paulo');
  await editor.getByLabel('UF', { exact: true }).fill('SP');
  await editor.getByLabel('Latitude', { exact: true }).fill('-23.55');
  await editor.getByLabel('Longitude', { exact: true }).fill('-46.63');
  await editor.getByRole('button', { name: 'Adicionar horário habitual' }).click();
  await editor.getByLabel('Horário habitual', { exact: true }).fill('18:00');
  await editor.getByRole('button', { name: 'Salvar comunidade' }).click();
  const matrixRow = page.getByRole('row').filter({ hasText: matrix });
  await expect(matrixRow).toContainText('Privada');
  await expect((await request.get(`${api}/api/communities/${slug}`)).status()).toBe(404);
  const secondRequest = await request.post(`${api}/api/admin/communities`, { headers, data: { name: chapel, slug: chapelSlug, type: 'CHAPEL', published: true } });
  expect(secondRequest.status()).toBe(201);
  const second = await secondRequest.json();
  await matrixRow.getByLabel(`Mais ações para ${matrix}`).click();
  await matrixRow.getByRole('button', { name: 'Publicar', exact: true }).click();
  await page.getByRole('dialog', { name: 'Publicar comunidade' }).getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(matrixRow).toContainText('Publicada');
  await matrixRow.getByRole('button', { name: 'Editar', exact: true }).click();
  editor = page.getByRole('dialog', { name: 'Editar comunidade' });
  await editor.getByLabel('História ou apresentação').fill('Texto revisado da comunidade de teste.');
  await editor.getByRole('button', { name: 'Salvar comunidade' }).click();
  await expect(editor).toHaveCount(0);
  await matrixRow.getByLabel(`Mais ações para ${matrix}`).click();
  await matrixRow.getByRole('button', { name: 'Detalhes', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'Detalhes da comunidade' });
  await expect(detail.getByText('Texto revisado da comunidade de teste.')).toBeVisible();
  await detail.getByRole('button', { name: 'Fechar', exact: true }).click();

  await visitor.goto('/');
  await expect(visitor.locator('a[href="/secretaria"]')).toHaveCount(0);
  await visitor.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Comunidades', exact: true }).click();
  await expect(visitor.getByRole('heading', { level: 1, name: 'Comunidades' })).toBeVisible();
  await expect(visitor.getByRole('heading', { level: 2 }).first()).toHaveText(matrix);
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(visitor, 'comunidades-lista-1440');
  await visitor.getByRole('link', { name: matrix, exact: true }).click();
  await expect(visitor.getByRole('heading', { name: matrix, level: 1 })).toBeVisible();
  await expect(visitor.getByText('Domingo · 18:00')).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Como chegar' })).toHaveAttribute('href', /destination=-23/);
  await expect(visitor.getByRole('heading', { name: 'Missas', exact: true })).toHaveCount(0);
  await expect(visitor.locator('#community-map iframe')).toHaveCount(0);
  await visitor.route('https://www.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>Mapa externo de teste</p>' }));
  await visitor.getByRole('button', { name: 'Mostrar mapa' }).click();
  await expect(visitor.locator('#community-map iframe')).toHaveCount(1);
  await visitor.getByRole('button', { name: 'Fechar mapa' }).click();

  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  await page.getByRole('button', { name: 'Novo evento', exact: true }).click();
  const eventEditor = page.getByRole('dialog', { name: 'Novo evento' });
  const isoDate = nextDate();
  await eventEditor.getByLabel('Missa ou evento').fill(celebration);
  await eventEditor.getByLabel('Tipo de evento').selectOption('MASS');
  await eventEditor.getByLabel('Data', { exact: true }).fill(isoDate);
  await eventEditor.getByLabel('Horário', { exact: true }).fill('16:00');
  await eventEditor.getByLabel('Celebrante', { exact: true }).fill('Equipe de teste');
  await eventEditor.getByLabel('Comunidade / Local de realização').selectOption({ label: `${matrix} — Igreja matriz` });
  const matrixId = await eventEditor.getByLabel('Comunidade / Local de realização').inputValue();
  await eventEditor.getByRole('checkbox', { name: 'Publicado na agenda pública' }).check();
  await eventEditor.getByRole('button', { name: 'Adicionar à agenda' }).click();
  const eventRow = page.getByRole('row').filter({ hasText: celebration });
  await expect(eventRow).toContainText(matrix);
  await visitor.reload();
  await expect(visitor.getByText(celebration, { exact: true })).toBeVisible();
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(visitor, 'comunidade-detalhe-1440');
  await visitor.getByRole('link', { name: 'Ver na agenda da paróquia' }).click();
  await expect(visitor.getByRole('heading', { name: celebration })).toBeVisible();
  await expect(visitor.getByLabel('Comunidade', { exact: true })).toHaveValue(slug);
  await visitor.getByLabel('Tipo de evento').selectOption('NOVENA');
  await expect(visitor.getByRole('heading', { name: 'Nenhum encontro publicado' })).toBeVisible();
  await visitor.getByLabel('Tipo de evento').selectOption('MASS');
  await expect(visitor.getByRole('heading', { name: celebration })).toBeVisible();

  await page.getByLabel('Filtrar por comunidade').selectOption(matrixId);
  await expect(eventRow).toBeVisible();
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'comunidade-agenda-administrativa');
  await eventRow.getByRole('button', { name: 'Editar', exact: true }).click();
  const editEvent = page.getByRole('dialog', { name: 'Editar evento' });
  await editEvent.getByLabel('Comunidade / Local de realização').selectOption(second.id);
  await editEvent.getByRole('button', { name: 'Atualizar evento' }).click();
  await expect(eventRow).toHaveCount(0);
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'Nenhum encontro publicado' })).toBeVisible();
  await visitor.goto(`/comunidades/${chapelSlug}`);
  await expect(visitor.getByText(celebration, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Comunidades', exact: true }).click();
  const chapelRow = page.getByRole('row').filter({ hasText: chapel });
  await chapelRow.getByLabel(`Mais ações para ${chapel}`).click();
  await chapelRow.getByRole('button', { name: 'Arquivar', exact: true }).click();
  const archive = page.getByRole('dialog', { name: 'Arquivar comunidade' });
  await expect(archive.getByText(/1 evento\(s\) futuro/)).toBeVisible();
  await archive.getByRole('button', { name: 'Arquivar', exact: true }).click();
  await expect(chapelRow).toContainText('Arquivada');
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'Comunidade não encontrada' })).toBeVisible();
  await visitor.goto(`/agenda?month=${isoDate.slice(0, 7)}`);
  await expect(visitor.getByRole('heading', { name: celebration })).toBeVisible();
  await expect(visitor.locator('.agenda-event').filter({ hasText: celebration })).toContainText('Local em confirmação');
  const storedEvents = await (await request.get(`${api}/api/admin/agenda`, { headers })).json();
  expect(storedEvents.find(({ title }: { title: string }) => title === celebration).communityId).toBe(second.id);
  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  await eventRow.getByLabel('Mais ações', { exact: true }).click();
  await eventRow.getByRole('button', { name: 'Cancelar evento', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click();
  await expect(eventRow).toContainText('Cancelado');
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: celebration })).toHaveCount(0);

  if (process.env.E2E_PREVIEW === '1') {
    const html = await request.get(`${api}/comunidades/${slug}`);
    expect(html.status()).toBe(200);
    expect(html.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(html.headers()['x-frame-options']).toBe('DENY');
    expect(html.headers()['cache-control']).toBe('no-store');
    const source = await html.text();
    expect(source).toContain('property="og:title"');
    const asset = source.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    expect(asset).toBeTruthy();
    expect((await request.get(`${api}${asset}`)).headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect((await request.get(`${api}/santadulce.jpeg`)).headers()['cache-control']).toBe('public, max-age=0, must-revalidate');
    expect((await request.get(`${api}/index.html`, { maxRedirects: 0 })).status()).toBe(308);
    const titles = await Promise.all(['/', '/agenda', '/privacidade', '/termos-de-uso', '/contribuicoes-e-reembolsos', '/cookies'].map(async (path) => {
      const markup = await (await request.get(`${api}${path}`)).text();
      return markup.match(/<meta property="og:title" content="([^"]+)"/)?.[1];
    }));
    expect(titles.every(Boolean)).toBe(true);
    expect(new Set(titles).size).toBe(titles.length);
    const hidden = await request.get(`${api}/comunidades/${chapelSlug}`);
    expect(hidden.status()).toBe(404);
    expect(hidden.headers()['x-robots-tag']).toContain('noindex');
    const sitemap = await (await request.get(`${api}/sitemap.xml`)).text();
    expect(sitemap).toContain(`/comunidades/${slug}`);
    expect(sitemap).not.toMatch(/secretaria|e2e-capela-comunidades/);
    expect((await request.get(`${api}/secretaria`)).headers()['x-robots-tag']).toContain('noindex');
    await visitor.goto(`${api}/comunidades/${slug}`);
    await expect(visitor.getByRole('heading', { name: matrix, level: 1 })).toBeVisible();
    const schema = await visitor.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(schema ?? '').name).toBe(matrix);
    await visitor.getByRole('button', { name: 'Mostrar mapa' }).click();
    await expect(visitor.frameLocator('iframe[title^="Mapa de"]').getByText('Mapa externo de teste')).toBeVisible();
  }
  await visitor.close();
});

test('navegação e comunidades respondem às seis larguras e às verificações automáticas de acessibilidade', async ({ page, context, request }) => {
  test.setTimeout(90_000);
  const visitor = await context.newPage();
  const axe = (target: typeof page) => new AxeBuilder({ page: target }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  await login(page, accounts.secretary, '/secretaria');
  await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
  const responsiveName = '[E2E] Capela para teste responsivo';
  const responsiveSlug = 'e2e-responsivo-comunidades';
  const created = await request.post(`${api}/api/admin/communities`, { headers: await sessionHeaders(page), data: {
    name: responsiveName, slug: responsiveSlug, type: 'CHAPEL', published: true, imagesAuthorized: true,
    images: [{ url: '/community/foto-e2e.png', alt: 'Imagem de teste' }, { url: '/community/galeria-e2e.png', alt: 'Galeria de teste' }],
  } });
  expect(created.status()).toBe(201);
  const imageData = await visitor.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 3;
    const drawing = canvas.getContext('2d')!;
    drawing.fillStyle = '#d5dcda';
    drawing.fillRect(0, 0, 4, 3);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const pixel = Buffer.from(imageData, 'base64');
  await visitor.route('**/community/*-e2e.png', (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
  const selectModule = async () => {
    const drawer = page.getByRole('button', { name: 'Abrir menu da secretaria' });
    if (await drawer.isVisible()) await drawer.click();
    await page.getByRole('button', { name: 'Comunidades', exact: true }).click();
  };
  await selectModule();
  await expect(page.getByRole('heading', { name: 'Comunidades', level: 1 })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: responsiveName })).toBeVisible();
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'comunidades-administracao-1440');
  const widthOkay = (target: typeof page) => target.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  for (const width of [360, 390, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await visitor.setViewportSize({ width, height: 900 });
    expect(await widthOkay(page)).toBe(true);
    await page.getByRole('button', { name: 'Nova comunidade' }).click();
    const drawer = page.getByRole('dialog', { name: 'Nova comunidade' });
    await expect(drawer).toBeVisible();
    expect(await drawer.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    if (width === 390) {
      expect((await axe(page)).violations).toEqual([]);
      if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'comunidades-editor-390');
    }
    await page.keyboard.press('Escape');
    const opened = await visitor.goto('/comunidades');
    expect(opened?.ok()).toBe(true);
    await expect(visitor.getByRole('heading', { name: 'Comunidades', level: 1 })).toBeVisible();
    await expect(visitor.locator('a[href="/secretaria"]')).toHaveCount(0);
    expect(await widthOkay(visitor)).toBe(true);
    await visitor.goto(`/comunidades/${responsiveSlug}`);
    await expect(visitor.getByRole('heading', { name: responsiveName, level: 1 })).toBeVisible();
    await expect(visitor.getByRole('img', { name: 'Imagem de teste', exact: true })).toBeVisible();
    await expect(visitor.getByRole('img', { name: 'Galeria de teste', exact: true })).toBeVisible();
    expect(await widthOkay(visitor)).toBe(true);
    if (width === 390) {
      expect((await axe(visitor)).violations).toEqual([]);
      if (process.env.E2E_EVIDENCE_DIR) await screenshot(visitor, 'comunidade-fotos-390');
    }
  }
  await visitor.route('**/community/*-e2e.png', (route) => route.fulfill({ contentType: 'image/png', body: 'arquivo indisponível' }));
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: responsiveName, level: 1 })).toBeVisible();
  await expect(visitor.getByRole('img', { name: 'Imagem de teste', exact: true })).toHaveCount(0);
  await expect(visitor.getByRole('heading', { name: 'Galeria', exact: true })).toBeHidden();
  await visitor.unrouteAll({ behavior: 'wait' });
  await visitor.setViewportSize({ width: 390, height: 900 });
  for (const path of ['/', '/agenda', '/privacidade', '/termos-de-uso', '/contribuicoes-e-reembolsos', '/cookies', '/comunidades']) {
    await visitor.goto(path);
    await visitor.getByRole('button', { name: 'Abrir menu' }).click();
    await expect(visitor.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Área do fiel' })).toBeVisible();
    await expect(visitor.locator('a[href="/secretaria"]')).toHaveCount(0);
    await visitor.keyboard.press('Escape');
  }
  await visitor.getByRole('button', { name: 'Abrir menu' }).click();
  await visitor.getByRole('link', { name: 'Área do fiel', exact: true }).click();
  await expect(visitor).toHaveURL(/\/fiel$/);
  await page.getByRole('button', { name: /Menu da conta/ }).click();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Secretaria paroquial' })).toBeVisible();
  await visitor.close();
});
