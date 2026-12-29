import { AxeBuilder } from '@axe-core/playwright';
import { expect, screenshot, test } from './support';

const publishedAt = '2026-12-01T18:00:00.000Z';
const publication = {
  slug: 'publicacao-editorial-demonstrativa',
  title: 'Um encontro para celebrar a vida da comunidade',
  summary: 'Publicação de teste para conferir a leitura e as referências à agenda.',
  subtitle: 'Subtítulo de teste',
  type: 'NEWS',
  publishAt: publishedAt,
  authorName: 'Equipe de teste',
  category: { slug: 'celebracoes', name: 'Celebrações' },
  community: { slug: 'capela-ensaio', name: 'Capela de ensaio' },
  event: { id: 'evento-de-ensaio', title: 'Celebração de teste', startsAt: publishedAt },
  content: [
    { type: 'heading', text: 'A programação' },
    { type: 'paragraph', text: 'Texto de teste com **destaque**, *ênfase* e [fonte](https://example.test).' },
    { type: 'quote', text: 'Trecho de exemplo.' },
    { type: 'list', text: 'Primeiro item\nSegundo item' },
  ],
  related: [],
};
const notice = {
  slug: 'aviso-editorial-demonstrativo', title: 'Aviso de teste sobre o atendimento', type: 'NOTICE',
  importance: 'URGENT', summary: 'Mensagem fictícia para conferir avisos urgentes.', publishAt: publishedAt,
};

test('portal editorial permite localizar e ler publicações em diferentes telas', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paroquia_cookie_choice', 'rejected'));
  await page.route('**/api/communities', (route) => route.fulfill({ json: [publication.community] }));
  await page.route('**/api/publication-categories', (route) => route.fulfill({ json: [publication.category] }));
  await page.route('**/api/publications**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(publication.slug)) return route.fulfill({ json: publication });
    const query = url.searchParams;
    const items = query.has('important') ? [notice] : query.has('q') || query.has('featured') ? [publication] : [publication, notice];
    return route.fulfill({ json: { items, page: 1, pages: 1, total: items.length } });
  });

  for (const width of [320, 390, 768, 1024, 1101, 1366, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/noticias');
    await expect(page.getByRole('heading', { name: 'Notícias e avisos', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: notice.title, exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390 || width === 1366) await screenshot(page, `publicacoes-lista-${width}`);
    await page.getByRole('searchbox').fill('encontro');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page).toHaveURL(/\/noticias\?q=encontro$/);
    await page.getByRole('link', { name: publication.title, exact: true }).click();
    await expect(page.getByRole('heading', { name: publication.title, exact: true })).toBeVisible();
    await expect(page.locator('.publication-prose strong')).toHaveText('destaque');
    await expect(page.getByRole('link', { name: 'Ver na agenda paroquial' })).toHaveAttribute('href', '/agenda?month=2026-12#evento-evento-de-ensaio');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390 || width === 1366) {
      await screenshot(page, `publicacoes-artigo-${width}`);
      const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(audit.violations).toEqual([]);
    }
  }
});
