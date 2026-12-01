import AxeBuilder from '@axe-core/playwright';
import { accounts, api, expect, login, screenshot, sessionHeaders, test } from './support';

const monthInBrasilia = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date());
const accessibilityTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test('barra lateral compacta mantém atalhos identificados e persiste após recarregar', async ({ page }) => {
  await login(page, accounts.admin, '/secretaria');
  await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Seções da secretaria' });
  const sidebar = page.getByRole('complementary').filter({ has: navigation });
  const agenda = navigation.getByRole('button', { name: 'Agenda', exact: true });
  const expandedWidth = (await sidebar.boundingBox())?.width ?? 0;
  expect(expandedWidth).toBeGreaterThan(0);
  await expect(navigation.getByRole('button', { name: 'Acessos', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Recolher barra lateral' }).click();
  const expand = page.getByRole('button', { name: 'Expandir barra lateral' });
  await expect(expand).toBeVisible();
  await expect.poll(async () => (await sidebar.boundingBox())?.width ?? expandedWidth).toBeLessThan(expandedWidth);

  const tooltip = page.getByRole('tooltip', { name: 'Agenda', exact: true });
  await agenda.hover();
  await expect(tooltip).toBeVisible();
  await page.getByRole('heading', { name: 'Painel administrativo' }).hover();
  await navigation.getByRole('button', { name: 'Visão geral', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(agenda).toBeFocused();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(agenda).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Agenda', exact: true, level: 1 })).toBeFocused();
  await expect(agenda).toHaveAttribute('aria-current', 'page');

  await page.reload();
  await expect(expand).toBeVisible();
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'secretaria-barra-compacta-1440');
  await expand.click();
  await expect(page.getByRole('button', { name: 'Recolher barra lateral' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Recolher barra lateral' })).toBeVisible();
});

test('secretaria navega pelo drawer e abre o perfil pelo menu da conta no celular', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, accounts.secretary, '/secretaria');
  const opener = page.getByRole('button', { name: 'Abrir menu da secretaria' });
  const drawer = page.getByRole('dialog', { name: 'Navegação da secretaria' });
  await opener.click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Acessos', exact: true })).toHaveCount(0);
  await expect(drawer.getByRole('link', { name: 'Ver site' })).toHaveAttribute('href', '/');
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await drawer.getByRole('button', { name: 'Membros', exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Membros', exact: true, level: 1 })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Carregar trilha de auditoria' })).toHaveCount(0);

  const account = page.getByRole('button', { name: /Menu da conta/ });
  const profile = page.getByRole('button', { name: 'Meu perfil', exact: true });
  await account.click();
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible();
  await profile.focus();
  await page.keyboard.press('Escape');
  await expect(profile).toHaveCount(0);
  await expect(account).toBeFocused();
  await account.click();
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'secretaria-menu-conta-390');
  await profile.click();
  await expect(page.getByRole('heading', { name: 'Meu perfil', exact: true, level: 1 })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('E-mail', { exact: true })).toHaveValue(accounts.secretary);

  const permissions = { headers: await sessionHeaders(page) };
  expect((await request.get(`${api}/api/admin/members`, permissions)).status()).toBe(200);
  expect((await request.get(`${api}/api/admin/users`, permissions)).status()).toBe(403);
  expect((await request.get(`${api}/api/admin/audit-logs`, permissions)).status()).toBe(403);
});

test('agenda compartilha filtros entre lista e calendário e cria rascunho pela data selecionada', async ({ page, request }) => {
  const month = monthInBrasilia();
  const publishedDate = `${month}-15`;
  const draftDate = `${month}-16`;
  const selectedDate = `${month}-20`;
  const eventTitle = '[E2E] Celebração criada pelo calendário';
  const fixturePublished = 'Missa de Exemplo';
  const fixtureDraft = 'Encontro em Rascunho';
  await login(page, accounts.secretary, '/secretaria');
  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  const staffHeaders = await sessionHeaders(page);
  let createdEventId: string | undefined;

  try {
    const table = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Data e horário', exact: true }) });
    await expect(table.getByText(fixturePublished, { exact: true })).toBeVisible();
    await expect(table.getByText(fixtureDraft, { exact: true })).toBeVisible();

    const beginning = page.getByLabel('Data inicial', { exact: true });
    const end = page.getByLabel('Data final', { exact: true });
    const search = page.getByLabel('Buscar eventos');
    const visibility = page.getByRole('combobox', { name: 'Visibilidade' });
    const extendedFilters = page.getByText(/^Mais filtros/);
    await extendedFilters.click();
    await beginning.fill(draftDate);
    await end.fill(draftDate);
    await visibility.selectOption('draft');
    await search.fill('Equipe de Exemplo');
    await expect(table.getByText(fixtureDraft, { exact: true })).toBeVisible();
    await expect(table.getByText(fixturePublished, { exact: true })).toHaveCount(0);

    const openCalendar = page.getByRole('button', { name: 'Calendário', exact: true });
    await openCalendar.click();
    await expect(table).toHaveCount(0);
    await expect(page.getByRole('table', { name: /^Calendário de / })).toBeVisible();
    const day = (value: string) => page.locator(`button[data-date="${value}"]`);
    const dayEvents = page.getByRole('region', { name: 'Eventos do dia' });
    await day(draftDate).click();
    await expect(day(draftDate)).toHaveAttribute('aria-pressed', 'true');
    await expect(dayEvents.getByText(fixtureDraft, { exact: true })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(day(publishedDate)).toBeFocused();
    await expect(day(publishedDate)).toHaveAttribute('aria-pressed', 'true');
    await expect(dayEvents.getByText(fixturePublished, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await expect(beginning).toHaveValue(draftDate);
    await expect(end).toHaveValue(draftDate);
    await expect(search).toHaveValue('Equipe de Exemplo');
    await expect(visibility).toHaveValue('draft');
    await expect(table.getByText(fixtureDraft, { exact: true })).toBeVisible();

    if (!await end.isVisible()) await extendedFilters.click();
    await end.fill(publishedDate);
    await expect(end).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert')).toContainText('A data final precisa ser igual ou posterior à inicial.');
    await page.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
    await expect(beginning).toHaveValue('');
    await expect(visibility).toHaveValue('');
    await openCalendar.click();
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await expect(day(draftDate)).toHaveCount(0);
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(day(draftDate)).toBeVisible();
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await page.getByRole('button', { name: 'Mês atual' }).click();
    await day(selectedDate).click();
    const create = dayEvents.getByRole('button', { name: 'Novo evento neste dia' });
    await create.click();
    const editor = page.getByRole('dialog', { name: 'Novo evento', exact: true });
    await expect(editor.getByLabel('Data', { exact: true })).toHaveValue(selectedDate);
    await expect(editor.getByLabel('Horário', { exact: true })).toHaveValue('');
    await expect(editor.getByRole('checkbox', { name: 'Publicado na agenda pública' })).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(editor).toHaveCount(0);
    await expect(create).toBeFocused();
    await create.click();
    await editor.getByLabel('Missa ou evento').fill('Alteração descartada');
    await page.keyboard.press('Escape');
    const discard = page.getByRole('dialog', { name: 'Descartar alterações?' });
    await discard.getByRole('button', { name: 'Descartar alterações', exact: true }).click();
    await expect(discard).toHaveCount(0);
    await expect(create).toBeFocused();
    await create.click();
    await expect(editor.getByLabel('Missa ou evento')).toHaveValue('');
    await editor.getByLabel('Missa ou evento').fill(eventTitle);
    await editor.getByLabel('Horário', { exact: true }).fill('18:20');
    await editor.getByLabel('Celebrante', { exact: true }).fill('Equipe de Teste');
    await editor.getByLabel('Comunidade / Local de realização').selectOption('external');
    await editor.getByLabel('Nome do local externo').fill('Local externo de teste');
    await editor.getByLabel('Endereço do local externo').fill('Rua de Teste, 10');
    await page.keyboard.press('Escape');
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(editor.getByLabel('Missa ou evento')).toHaveValue(eventTitle);
    await expect(editor.getByLabel('Horário', { exact: true })).toHaveValue('18:20');
    const saving = page.waitForResponse((response) => response.url().endsWith('/api/admin/agenda') && response.request().method() === 'POST');
    await editor.getByRole('button', { name: /Adicionar à agenda|Criar evento|Salvar evento/ }).click();
    const response = await saving;
    expect(response.status()).toBe(201);
    const { event } = await response.json();
    createdEventId = event.id;
    expect(event.published).toBe(false);
    expect(event.startsAt).toBe(new Date(`${selectedDate}T18:20:00-03:00`).toISOString());
    await expect(dayEvents.getByText(eventTitle, { exact: true })).toBeVisible();
    await expect(dayEvents.getByText('Rascunho', { exact: true })).toBeVisible();

    const published = await request.get(`${api}/api/agenda?month=${month}`);
    expect(published.ok()).toBe(true);
    const publicEvents: { id: string; title: string }[] = await published.json();
    expect(publicEvents.some(({ title }) => title === fixturePublished)).toBe(true);
    expect(publicEvents.some(({ id }) => id === createdEventId)).toBe(false);
    if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'secretaria-calendario-1440');
  } finally {
    if (createdEventId) {
      const removed = await request.delete(`${api}/api/admin/agenda/${createdEventId}`, { headers: staffHeaders });
      expect(removed.ok()).toBe(true);
    }
  }
});

test('calendário e navegação administrativa passam pelas verificações de reflow e acessibilidade', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await login(page, accounts.admin, '/secretaria');
  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  await page.getByRole('button', { name: 'Calendário', exact: true }).click();
  const calendarDay = page.locator(`button[data-date="${monthInBrasilia()}-15"]`);
  await calendarDay.click();
  await expect(page.getByRole('region', { name: 'Eventos do dia' }).getByText('Missa de Exemplo')).toBeVisible();

  const audit = async (name: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(accessibilityTags).analyze();
    expect.soft(violations.map(({ id, nodes }) => ({ id, elements: nodes.map(({ target }) => target) })), name).toEqual([]);
  };
  await audit('calendário a 1366 px');
  for (const width of [320, 360, 375, 390, 425, 768, 1024, 1366, 1440, 1920]) {
    await test.step(`calendário a ${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await expect(calendarDay).toBeVisible();
      await expect(page.getByRole('button', { name: /Menu da conta/ })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const bounds = await calendarDay.boundingBox();
      expect(bounds?.x).toBeGreaterThanOrEqual(0);
      expect((bounds?.x ?? width) + (bounds?.width ?? width)).toBeLessThanOrEqual(width + 1);
    });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.E2E_EVIDENCE_DIR) await screenshot(page, 'secretaria-calendario-390');
  await audit('calendário a 390 px');
  await page.getByRole('button', { name: 'Abrir menu da secretaria' }).click();
  await expect(page.getByRole('dialog', { name: 'Navegação da secretaria' })).toBeVisible();
  await audit('drawer da secretaria a 390 px');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Menu da conta/ }).click();
  await expect(page.getByRole('button', { name: 'Meu perfil', exact: true })).toBeVisible();
  await audit('menu da conta a 390 px');
});
