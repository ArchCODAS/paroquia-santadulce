import { AxeBuilder } from '@axe-core/playwright';
import { accounts, api, apiToken, expect, login, screenshot, sessionHeaders, test } from './support';

const endpoint = (path: string) => `${api}/api${path}`;
const title = (prefix: string) => `[E2E] ${prefix} ${Date.now()}`;
const fields = (name: string) => ({
  title: name,
  summary: 'Comunicado criado no ambiente de testes da paróquia.',
  content: [{ type: 'paragraph', text: 'Conteúdo institucional fictício para validação.' }],
  type: 'NEWS',
  status: 'DRAFT',
});

test('secretaria cria e pré-visualiza notícia e disponibiliza a publicação no portal', async ({ page, request }) => {
  const name = title('Notícia publicada pela secretaria');
  await login(page, accounts.secretary, '/secretaria');
  await page.getByRole('button', { name: 'Publicações', exact: true }).click();
  await page.getByRole('button', { name: 'Nova publicação' }).click();
  await page.getByLabel('Título', { exact: true }).fill(name);
  await page.getByLabel('Resumo', { exact: true }).fill('Resumo da notícia para o portal.');
  await page.getByLabel('Conteúdo do bloco 1').fill('Texto integral da notícia de teste.');
  await page.getByRole('button', { name: 'Pré-visualizar' }).click();
  await expect(page.getByText('Texto integral da notícia de teste.', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Voltar à edição' }).click();
  await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).click();
  await expect(page.getByText('Rascunho salvo.', { exact: true })).toBeVisible();
  const headers = await sessionHeaders(page);
  const list = await request.get(endpoint(`/admin/publications?${new URLSearchParams({ search: name })}`), { headers });
  expect(list.ok()).toBeTruthy();
  const { items: [item] } = await list.json();
  expect(item.status).toBe('DRAFT');
  expect((await request.get(endpoint(`/publications/${item.slug}`))).status()).toBe(404);
  await page.getByRole('searchbox', { name: 'Pesquisar publicações' }).fill(name);
  await page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByRole('textbox', { name: 'Resumo', exact: true }).fill('Resumo revisado antes de publicar.');
  await page.getByText('Visibilidade', { exact: true }).click();
  await page.getByLabel('Destacar na página inicial').check();
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await screenshot(page, 'cms-revisao-publicacao');
  await page.getByRole('button', { name: 'Publicar agora', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: name }).getByText('Publicado', { exact: true })).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('link', { name, exact: true }).first()).toBeVisible();
  await page.goto('/noticias');
  await page.getByRole('link', { name, exact: true }).first().click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByText('Texto integral da notícia de teste.', { exact: true })).toBeVisible();
  const cookies = page.getByRole('button', { name: /Recusar/ });
  if (await cookies.isVisible()) await cookies.click();
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390 || width === 1440) await screenshot(page, `noticia-${width}`);
  }
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accessibility.violations).toEqual([]);
  const archive = await request.patch(endpoint(`/admin/publications/${item.id}`), { headers, data: { status: 'ARCHIVED' } });
  expect(archive.ok()).toBeTruthy();
});

test('API impede acesso indevido e aplica agenda e expiração sem agendador', async ({ request }) => {
  const secretary = { Authorization: `Bearer ${await apiToken(request, accounts.secretary)}` };
  const member = { Authorization: `Bearer ${await apiToken(request, accounts.member)}` };
  const admin = { Authorization: `Bearer ${await apiToken(request, accounts.admin)}` };
  expect((await request.get(endpoint('/admin/publications'))).status()).toBe(401);
  expect((await request.get(endpoint('/admin/publications'), { headers: member })).status()).toBe(403);
  const name = title('Aviso temporário');
  const now = Date.now();
  const minutes = (amount: number) => new Date(now + amount * 60_000).toISOString();
  const created = await request.post(endpoint('/admin/publications'), { headers: secretary, data: {
    ...fields(name), type: 'NOTICE', status: 'SCHEDULED', publishAt: minutes(15), expiresAt: minutes(30),
  } });
  expect(created.ok()).toBeTruthy();
  const body = await created.json();
  const item = body.publication ?? body;
  const detail = endpoint(`/publications/${item.slug}`);
  const edit = (data: object) => request.patch(endpoint(`/admin/publications/${item.id}`), { headers: secretary, data });
  expect((await request.get(detail)).status()).toBe(404);
  expect((await edit({ status: 'PUBLISHED', publishAt: minutes(-30), expiresAt: minutes(30) })).ok()).toBeTruthy();
  expect((await request.get(detail)).status()).toBe(200);
  if (process.env.E2E_PREVIEW === '1') {
    const html = await request.get(`${api}/noticias/${item.slug}`);
    expect(html.status()).toBe(200);
    expect(await html.text()).toContain(name);
    expect(await html.text()).toContain('application/ld+json');
    expect(await (await request.get(`${api}/sitemap.xml`)).text()).toContain(`/noticias/${item.slug}`);
  }
  expect((await edit({ expiresAt: minutes(-15) })).ok()).toBeTruthy();
  expect((await request.get(detail)).status()).toBe(404);
  expect((await edit({ status: 'UNPUBLISHED' })).ok()).toBeTruthy();
  expect((await request.get(detail)).status()).toBe(404);
  expect((await edit({ status: 'ARCHIVED' })).ok()).toBeTruthy();
  expect((await request.delete(endpoint(`/admin/publications/${item.id}`), { headers: secretary })).status()).toBe(403);
  expect((await request.delete(endpoint(`/admin/publications/${item.id}`), { headers: admin, data: { confirm: true } })).ok()).toBeTruthy();
});

test('categoria, vínculos e imagem são publicados com o registro', async ({ request }) => {
  const headers = { Authorization: `Bearer ${await apiToken(request, accounts.secretary)}` };
  const name = title('Notícia de comunidade');
  const categorySlug = `e2e-publicacoes-${Date.now()}`;
  const categoryResponse = await request.post(endpoint('/admin/publication-categories'), {
    headers, data: { name: 'Categoria de teste', slug: categorySlug },
  });
  expect(categoryResponse.ok()).toBeTruthy();
  const categoryBody = await categoryResponse.json();
  const category = categoryBody.category ?? categoryBody;
  const options = await request.get(endpoint('/admin/publications/options'), { headers });
  expect(options.ok()).toBeTruthy();
  const { communities, events } = await options.json();
  const community = communities.find((row: { published?: boolean }) => row.published) ?? communities[0];
  const event = events.find((row: { published?: boolean; cancelled?: boolean }) => row.published && !row.cancelled) ?? events[0];
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAABaCAIAAAD8YgW4AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAA2klEQVR4nO3QQQ0AAAyEsPkXexrmoi9qgIRbiDOZNBppNNJopNFIo5FGI41GGo00Gmk00mik0UijkUYjjUYajTQaaTTSaKTRSKORRiONRhqNNBppNNJopNFIo5FGI41GGo00Gmk00mik0UijkUYjjUYajTQaaTTSaKTRSKORRiONRhqNNBppNNJopNFIo5FGI41GGo00Gmk00mik0UijkUYjjUYajTQaaTTSaKTRSKORRiONRhqNNBppNNJopNFIo5FGI41GGo00Gmk00mik0UijkUYjjUYaPeMB2qCwvLuN28EAAAAASUVORK5CYII=', 'base64');
  const upload = await request.post(endpoint('/admin/publications/media?alt=Imagem%20de%20teste&authorized=true'), {
    headers: { ...headers, 'Content-Type': 'image/png' }, data: image,
  });
  expect(upload.ok()).toBeTruthy();
  const { url } = await upload.json();
  expect((await request.get(`${api}${url}`)).status()).toBe(404);
  const create = await request.post(endpoint('/admin/publications'), { headers, data: {
    ...fields(name), status: 'PUBLISHED', categoryId: category.id, communityId: community?.id, eventId: event?.id,
    coverUrl: url, coverAlt: 'Imagem de teste', mediaAuthorized: true,
  } });
  expect(create.ok()).toBeTruthy();
  const body = await create.json();
  const item = body.publication ?? body;
  const query = new URLSearchParams({ q: name, category: categorySlug });
  const filtered = await request.get(endpoint(`/publications?${query}`));
  const { items } = await filtered.json();
  expect(items.map(({ slug }: { slug: string }) => slug)).toEqual([item.slug]);
  const asset = await request.get(`${api}${url}`);
  expect(asset.ok()).toBeTruthy();
  expect(asset.headers()['content-type']).toContain('image/webp');
  expect((await request.patch(endpoint(`/admin/publications/${item.id}`), { headers, data: { status: 'UNPUBLISHED' } })).ok()).toBeTruthy();
  expect((await request.get(`${api}${url}`)).status()).toBe(404);
  expect((await request.patch(endpoint(`/admin/publication-categories/${category.id}`), { headers, data: { archived: true } })).ok()).toBeTruthy();
});
