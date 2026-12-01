import { accounts, api, apiToken, expect, fixturePassword, login, screenshot, sessionHeaders, test } from './support';

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

test('secretaria consulta fiéis e recebe 403 em contas e auditoria', async ({ page, request }) => {
  await login(page, accounts.secretary, '/secretaria');
  await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Acessos', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Carregar trilha de auditoria' })).toHaveCount(0);
  const headers = await sessionHeaders(page);
  for (const path of ['/admin/dashboard', '/admin/members', '/admin/agenda', '/admin/donations']) {
    expect((await request.get(`${api}/api${path}`, { headers })).status()).toBe(200);
  }
  for (const path of ['/admin/users', '/admin/audit-logs']) {
    expect((await request.get(`${api}/api${path}`, { headers })).status()).toBe(403);
  }
  const search = page.getByLabel(/Buscar membros/);
  if (!await search.isVisible()) await page.getByRole('button', { name: /Membros|Gestão/ }).click();
  await search.fill('11999990001');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('Fiel de Teste', { exact: true })).toBeVisible();
  await expect(page.getByText('Outro Fiel de Teste', { exact: true })).toHaveCount(0);
});

test('secretaria cria, edita, publica, despublica e exclui um evento', async ({ page, context, request }) => {
  const title = '[E2E] Celebração da comunidade';
  const revised = '[E2E] Celebração revisada';
  const visitor = await context.newPage();
  try {
    await login(page, accounts.secretary, '/secretaria');
    await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
    await page.getByRole('button', { name: 'Agenda', exact: true }).click();
    await page.getByRole('button', { name: 'Novo evento', exact: true }).click();
    const titleInput = page.getByLabel('Missa ou evento');
    const dateInput = page.getByLabel('Data', { exact: true });
    const timeInput = page.getByLabel('Horário', { exact: true });
    const date = `${today().slice(0, 7)}-20`;
    await page.getByRole('button', { name: /Adicionar à agenda|Criar evento|Salvar evento/ }).click();
    expect(await titleInput.evaluate((input) => (input as HTMLInputElement).validity.valueMissing)).toBe(true);
    const invalid = await request.post(`${api}/api/admin/agenda`, {
      headers: await sessionHeaders(page),
      data: { title, celebrant: 'Equipe de Teste', startsAt: '2026-02-30T18:45', published: false },
    });
    expect(invalid.status()).toBe(400);
    await dateInput.fill(date);
    await timeInput.fill('18:45');
    await titleInput.fill(title);
    await page.getByLabel('Celebrante', { exact: true }).fill('Equipe de Teste');
    await page.getByLabel('Comunidade / Local de realização').selectOption('external');
    await page.getByLabel('Nome do local externo').fill('Local externo de teste');
    await page.getByLabel('Endereço do local externo').fill('Rua de Teste, 10');
    await page.getByLabel('Observações').fill('Encontro preparado pela equipe.');
    await expect(page.getByRole('checkbox', { name: 'Publicado na agenda pública' })).not.toBeChecked();
    await page.getByRole('button', { name: /Adicionar à agenda|Criar evento|Salvar evento/ }).click();
    const row = page.getByRole('row').filter({ hasText: title });
    await expect(row).toContainText('Rascunho');
    await page.getByLabel('Buscar eventos').fill(title);
    await page.getByRole('combobox', { name: 'Visibilidade' }).selectOption('draft');
    await expect(row).toBeVisible();
    await expect(page.getByRole('row')).toHaveCount(2);
    await page.getByLabel('Buscar eventos').clear();
    await page.getByRole('combobox', { name: 'Visibilidade' }).selectOption('');
    await visitor.goto('/agenda');
    await expect(visitor.getByRole('heading', { name: 'Missa de Exemplo' })).toBeVisible();
    await expect(visitor.getByText(title)).toHaveCount(0);

    await row.getByRole('button', { name: 'Editar', exact: true }).click();
    await expect(dateInput).toHaveValue(date);
    await expect(timeInput).toHaveValue('18:45');
    await titleInput.fill(revised);
    await page.getByRole('button', { name: 'Atualizar evento', exact: true }).click();
    const edited = page.getByRole('row').filter({ hasText: revised });
    const actions = edited.getByLabel('Mais ações', { exact: true });
    await actions.focus();
    await page.keyboard.press('Enter');
    await expect(edited.getByRole('button', { name: 'Publicar', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(actions).toBeFocused();
    await actions.click();
    await edited.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(edited).toContainText('Publicado');
    await visitor.reload();
    await expect(visitor.getByRole('heading', { name: revised })).toBeVisible();
    await expect(visitor.locator('.agenda-event').filter({ hasText: revised })).toContainText('18:45');
    await actions.click();
    await edited.getByRole('button', { name: 'Despublicar', exact: true }).click();
    await expect(edited).toContainText('Rascunho');
    await visitor.reload();
    await expect(visitor.getByRole('heading', { name: 'Missa de Exemplo' })).toBeVisible();
    await expect(visitor.getByRole('heading', { name: revised })).toHaveCount(0);
    await actions.click();
    await edited.getByRole('button', { name: 'Excluir', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Excluir/ }).click();
    await expect(edited).toHaveCount(0);
  } finally {
    await visitor.close();
  }
});

test('conciliação filtra, ordena e pagina resultados', async ({ page }) => {
  await login(page, accounts.secretary, '/secretaria');
  await page.getByRole('button', { name: 'Contribuições', exact: true }).click();
  await page.getByLabel('Buscar contribuições').fill('Listagem E2E');
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('PENDING');
  await page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('DONATION');
  await page.getByRole('combobox', { name: 'Ordenação', exact: true }).selectOption({ label: 'Menor valor' });
  await page.getByLabel('De', { exact: true }).fill(today());
  await page.getByLabel('Até', { exact: true }).fill(today());
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await expect(page.getByText(/Página 1 de 2/)).toBeVisible();
  await expect(page.getByRole('row').nth(1)).toContainText('Listagem E2E 01');
  await page.getByRole('button', { name: 'Próxima', exact: true }).click();
  await expect(page.getByText(/Página 2 de 2/)).toBeVisible();
  await expect(page.getByRole('row').nth(1)).toContainText('Listagem E2E 21');
  await page.getByRole('button', { name: 'Anterior', exact: true }).click();
  await expect(page.getByText(/Página 1 de 2/)).toBeVisible();
  await page.getByLabel('Buscar contribuições').fill('sem resultados e2e');
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  await expect(page.getByRole('heading', { name: 'Nenhuma contribuição encontrada' })).toBeVisible();
});

test('conciliação confirma e cancela valores exatos e audita transições', async ({ page, request }) => {
  await login(page, accounts.secretary, '/secretaria');
  await expect(page.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
  const staffHeaders = await sessionHeaders(page);
  const dashboard = async () => (await request.get(`${api}/api/admin/dashboard`, { headers: staffHeaders })).json();
  const before = await dashboard();
  const create = async (name: string, amount: string, key: string) => {
    const response = await request.post(`${api}/api/donations/pix`, {
      headers: { 'Idempotency-Key': key },
      data: { nome: name, email: 'reconciliacao-e2e@example.test', kind: 'DONATION', amount },
    });
    return { status: response.status(), body: await response.json() };
  };
  const approvals = await Promise.all([
    create('Conciliação Aprovar E2E', '35.43', 'e2e-reconciliacao-aprovar'),
    create('Conciliação Aprovar E2E', '35.43', 'e2e-reconciliacao-aprovar'),
  ]);
  expect(approvals.map(({ status }) => status).sort()).toEqual([200, 201]);
  const first = approvals[0].body.donation;
  expect(first.id).toBe(approvals[1].body.donation.id);
  expect((await create('Conciliação Cancelar E2E', '48.06', 'e2e-reconciliacao-cancelar')).status).toBe(201);

  await page.getByRole('button', { name: 'Contribuições', exact: true }).click();
  await page.getByLabel('Buscar contribuições').fill('reconciliacao-e2e@example.test');
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  const approve = page.getByRole('row').filter({ hasText: 'Conciliação Aprovar E2E' });
  const cancel = page.getByRole('row').filter({ hasText: 'Conciliação Cancelar E2E' });
  await expect(approve).toContainText('35,43');
  await expect(approve.getByRole('cell', { name: /35,43/ })).toHaveCSS('white-space', 'nowrap');
  await approve.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar pagamento', exact: true }).click();
  await expect(approve).toContainText('Confirmada');
  await cancel.getByRole('button', { name: 'Cancelar', exact: true }).click();
  const reason = page.getByLabel('Motivo do cancelamento');
  await reason.fill('Pagamento de teste não localizado');
  await page.keyboard.press('Escape');
  const discard = page.getByRole('dialog', { name: 'Descartar alterações?' });
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(reason).toHaveValue('Pagamento de teste não localizado');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar contribuição', exact: true }).click();
  await expect(cancel).toContainText('Cancelada');
  await expect(page.getByRole('heading', { name: 'Contribuições (2)' })).toBeFocused();
  await expect(cancel).not.toContainText('Pagamento de teste não localizado');
  await expect(cancel).not.toContainText('reconciliacao-e2e@example.test');
  await cancel.getByRole('button', { name: 'Detalhes', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'Detalhes da contribuição' });
  await expect(detail).toContainText('Pagamento de teste não localizado');
  await expect(detail).toContainText('reconciliacao-e2e@example.test');
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  const after = await dashboard();
  expect(Math.round(after.totalReceived * 100) - Math.round(before.totalReceived * 100)).toBe(3543);
  expect(after.approvedDonations - before.approvedDonations).toBe(1);
  expect(after.totalDonations - before.totalDonations).toBe(2);
  const duplicate = await request.patch(`${api}/api/admin/donations/${first.id}/status`, {
    headers: staffHeaders, data: { status: 'APPROVED' },
  });
  expect(duplicate.status()).toBe(409);
  const adminToken = await apiToken(request, accounts.admin);
  const audit = await request.get(`${api}/api/admin/audit-logs`, { headers: auth(adminToken) });
  const logs = await audit.json();
  expect(logs.filter((item: { entityId: string; action: string }) => item.entityId === first.id && item.action === 'DONATION_APPROVED')).toHaveLength(1);
  await screenshot(page, 'conciliacao-1440');
  if (process.env.E2E_EVIDENCE_DIR) {
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      await screenshot(page, `conciliacao-filtrada-${width}`);
    }
  }
});

test('administrador cria e remove acesso da secretaria e consulta a trilha de auditoria', async ({ page, context }) => {
  const email = 'acesso-e2e@example.test';
  const staff = await context.newPage();
  try {
    await login(page, accounts.admin, '/secretaria');
    await page.getByRole('button', { name: 'Acessos', exact: true }).click();
    await page.getByRole('button', { name: 'Novo acesso', exact: true }).click();
    const form = page.locator('form').filter({ has: page.getByLabel('Senha inicial') });
    await form.getByLabel('Nome', { exact: true }).fill('Novo Acesso E2E');
    await form.getByLabel('E-mail', { exact: true }).fill(email);
    await form.getByLabel('Senha inicial').fill(fixturePassword);
    await form.getByLabel(/Perfil/).selectOption('SECRETARY');
    await page.keyboard.press('Escape');
    const discard = page.getByRole('dialog', { name: 'Descartar alterações?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(form.getByLabel('E-mail', { exact: true })).toHaveValue(email);
    await expect(form.getByLabel('Senha inicial')).toHaveValue(fixturePassword);
    await form.getByRole('button', { name: 'Criar acesso', exact: true }).click();
    const row = page.getByRole('row').filter({ hasText: email });
    await expect(row).toContainText('Secretaria');
    await login(staff, email, '/secretaria');
    await expect(staff.getByRole('heading', { name: 'Painel administrativo' })).toBeVisible();
    await staff.getByRole('button', { name: /Menu da conta/ }).click();
    await staff.getByRole('button', { name: 'Meu perfil', exact: true }).click();
    await expect(staff.getByLabel('E-mail', { exact: true })).toHaveAttribute('readonly', '');
    await staff.getByLabel('Nome', { exact: true }).fill('Acesso Atualizado E2E');
    await staff.getByRole('button', { name: 'Salvar alterações', exact: true }).click();
    await expect(staff.getByText('Perfil atualizado.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Atualizar', exact: true }).click();
    await expect(row).toContainText('Acesso Atualizado E2E');
    await row.getByRole('button', { name: 'Excluir', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Excluir/ }).click();
    await expect(row).toHaveCount(0);
    await staff.reload();
    await expect(staff.getByRole('heading', { name: 'Secretaria paroquial' })).toBeVisible();
    const audit = page.getByRole('button', { name: 'Carregar trilha de auditoria' });
    if (!await audit.isVisible()) await page.getByRole('button', { name: /Membros|Gestão/ }).click();
    await audit.click();
    await expect(page.getByRole('region', { name: 'Registros da auditoria' }).getByText('Acesso excluído', { exact: true }).first()).toBeVisible();
  } finally {
    await staff.close();
  }
});
