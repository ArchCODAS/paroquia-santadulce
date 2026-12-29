import { AxeBuilder } from '@axe-core/playwright';
import { accounts, api, expect, login, screenshot, sessionHeaders, test } from './support';

const listPath = '/secretaria/publicacoes';
const editorPath = `${listPath}/nova`;
const tag = `E2E CMS ${Date.now()}`;
const author = `${tag} Autor`;
const draftTitle = `${tag} Rascunho`;
const publishedTitle = `${tag} Notícia`;

test('secretaria usa filtros combinados e remove um filtro sem perder a pesquisa', async ({ page, request }) => {
  await login(page, accounts.secretary, '/secretaria');
  await page.getByRole('button', { name: 'Publicações', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${listPath}$`));
  const headers = await sessionHeaders(page);
  for (const [title, status] of [[draftTitle, 'DRAFT'], [publishedTitle, 'PUBLISHED']]) {
    const result = await request.post(`${api}/api/admin/publications`, { headers, data: {
      title, status, type: 'NEWS', authorName: author,
      summary: 'Resumo de teste de pesquisa editorial.',
      content: [{ type: 'paragraph', text: 'Conteúdo fictício para verificar a listagem.' }],
    } });
    expect(result.ok()).toBeTruthy();
  }
  const search = page.getByRole('searchbox', { name: 'Pesquisar publicações' });
  await search.fill(tag);
  const draft = page.getByRole('row').filter({ hasText: draftTitle });
  const published = page.getByRole('row').filter({ hasText: publishedTitle });
  await expect(draft).toBeVisible();
  await expect(published).toBeVisible();
  await screenshot(page, 'cms-publicacoes-lista');

  const drafts = page.getByRole('button', { name: 'Rascunhos', exact: true });
  await drafts.click();
  await expect(drafts).toHaveAttribute('aria-pressed', 'true');
  await expect(draft).toBeVisible();
  await expect(published).toHaveCount(0);
  const filters = page.getByRole('button', { name: /^Filtros/ });
  await filters.click();
  await expect(filters).toHaveAttribute('aria-expanded', 'true');
  await page.getByLabel('Filtrar por autor').fill('Autor inexistente na suíte');
  await screenshot(page, 'cms-publicacoes-filtros');
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await expect(draft).toHaveCount(0);
  await page.getByRole('button', { name: /Remover filtro.*Autor/i }).click();
  await expect(draft).toBeVisible();
  await expect(search).toHaveValue(tag);
});

test('edição de rascunho é salva automaticamente com controle de revisão', async ({ page, request }) => {
  await login(page, accounts.secretary, '/secretaria');
  await page.getByRole('button', { name: 'Publicações', exact: true }).click();
  const headers = await sessionHeaders(page);
  const created = await request.post(`${api}/api/admin/publications`, { headers, data: {
    title: `${tag} Salvamento`, status: 'DRAFT', type: 'NEWS',
    content: [{ type: 'paragraph', text: 'Primeira versão de teste.' }],
  } });
  expect(created.ok()).toBeTruthy();
  const initial = await created.json();
  const endpoint = `${api}/api/admin/publications/${initial.id}`;
  await page.goto(`${listPath}/${initial.id}/editar`);
  const body = page.getByLabel('Texto da publicação');
  await expect(body).toHaveValue('Primeira versão de teste.');
  await body.fill('Versão salva sem clicar no botão.');
  await expect.poll(async () => {
    const response = await request.get(endpoint, { headers });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).content[0].text;
  }).toBe('Versão salva sem clicar no botão.');
  expect((await request.get(`${api}/api/publications/${initial.slug}`)).status()).toBe(404);

  const updated = await request.patch(endpoint, { headers, data: {
    content: [{ type: 'paragraph', text: 'Conteúdo salvo em outra sessão de teste.' }],
  } });
  expect(updated.ok()).toBeTruthy();
  const conflicting = page.waitForResponse((response) => response.url().endsWith(`/api/admin/publications/${initial.id}`)
    && response.request().method() === 'PATCH' && response.status() === 409);
  await body.fill('Alterações locais preservadas após conflito.');
  await conflicting;
  await expect(body).toHaveValue('Alterações locais preservadas após conflito.');
  await expect.poll(async () => (await (await request.get(endpoint, { headers })).json()).content[0].text)
    .toBe('Conteúdo salvo em outra sessão de teste.');
});

test('rota dedicada preserva edição, permite prévia mobile e protege alterações', async ({ page, request }) => {
  test.setTimeout(75_000);
  await login(page, accounts.secretary, '/secretaria');
  await page.getByRole('button', { name: 'Publicações', exact: true }).click();
  const headers = await sessionHeaders(page);
  if (process.env.E2E_PREVIEW === '1') {
    const response = await request.get(`${api}${editorPath}`);
    expect(response.ok()).toBeTruthy();
    expect(response.headers()['x-robots-tag']).toMatch(/noindex/);
  }
  await page.getByRole('button', { name: 'Nova publicação' }).click();
  await expect(page).toHaveURL(new RegExp(`${editorPath}$`));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Nova publicação' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar às publicações' }).click();
  await page.getByRole('button', { name: 'Nova publicação' }).click();
  await screenshot(page, 'cms-editor-novo');

  await page.getByLabel('Título', { exact: true }).fill(`${tag} Prévia`);
  await page.getByLabel('Texto da publicação').fill('Texto editorial para ler em diferentes larguras.');
  await page.getByText('SEO e URL', { exact: true }).click();
  await expect(page.getByLabel('Slug', { exact: true })).toHaveValue(new RegExp('^e2e-cms-\\d+-previa$'));
  await screenshot(page, 'cms-editor-configuracoes');
  await page.getByRole('button', { name: 'Adicionar imagem de capa' }).click();
  await page.getByLabel('Descreva a foto').fill('Capa fictícia de teste');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#174747';
    context.fillRect(0, 0, 160, 90);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const file = { name: 'capa-teste.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  await page.getByLabel('Selecionar foto').setInputFiles(file);
  await expect(page.getByRole('button', { name: 'Enviar foto' })).toBeDisabled();
  await page.getByLabel('Confirmo que a foto pode ser divulgada pela paróquia.').check();
  const uploadResponse = page.waitForResponse((response) => response.url().includes('/api/admin/publications/media?') && response.status() === 201);
  await page.getByRole('button', { name: 'Enviar foto' }).click();
  const image = await (await uploadResponse).json();
  expect((await request.get(`${api}${image.url}`)).status()).toBe(404);
  await expect(page.getByRole('img', { name: 'Capa fictícia de teste' })).toBeVisible();
  await screenshot(page, 'cms-editor-upload');
  await page.getByRole('button', { name: 'Pré-visualizar' }).click();
  await page.getByRole('button', { name: 'Celular', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Celular', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Texto editorial para ler em diferentes larguras.', { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Capa fictícia de teste' })).toBeVisible();
  await screenshot(page, 'cms-editor-previa-celular');
  await page.getByRole('button', { name: 'Voltar à edição' }).click();
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(`${tag} Prévia`);

  for (const width of [320, 360, 390, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390 || width === 1440) await screenshot(page, `cms-editor-${width}`);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const status = page.getByRole('combobox', { name: 'Status da publicação' });
  if (!await status.isVisible()) await page.getByText('Configurações', { exact: true }).click();
  await expect(status).toBeVisible();
  await status.selectOption('SCHEDULED');
  await expect(page.getByLabel('Data de publicação (Bahia)')).toBeVisible();
  await screenshot(page, 'cms-editor-agendamento-390');
  await status.selectOption('DRAFT');
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accessibility.violations).toEqual([]);
  const discardPrompt = page.waitForEvent('dialog');
  await page.evaluate(() => setTimeout(() => history.back(), 0));
  const dialog = await discardPrompt;
  expect(dialog.type()).toBe('confirm');
  await dialog.dismiss();
  await expect(page).toHaveURL(new RegExp(`${editorPath}$`));
  await expect(page.getByLabel('Título', { exact: true })).toHaveValue(`${tag} Prévia`);
  page.once('dialog', async (dialog) => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
  await page.getByRole('button', { name: 'Voltar às publicações' }).click();
  await expect(page).toHaveURL(new RegExp(`${listPath}$`));
});
