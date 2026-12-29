import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { accounts, api, apiToken, expect, fixturePassword, lastCode, login, screenshot, test } from './support';

const email = 'cadastro-e2e@example.test';
const phoneAccount = 'telefone-e2e@example.test';
const phone = '11999990202';
const resetPassword = 'RestauradaLocal@2026';
const newPassword = 'AlteradaLocal@2026';

async function openRegistration(page: Page, name: string, account: string, telephone: string) {
  await page.goto('/fiel');
  await page.getByRole('button', { name: /Cadastre-se/ }).click();
  await page.getByLabel('Nome completo').fill(name);
  await page.getByLabel('Telefone para confirmação').fill(telephone);
  await page.getByLabel('E-mail', { exact: true }).fill(account);
  await page.getByLabel('Senha', { exact: true }).fill(fixturePassword);
}

test('fiel cadastra por e-mail, reenvia código, edita e exporta perfil, contribui e encerra sessão', async ({ page, request }) => {
  await openRegistration(page, 'Cadastro E2E', email, '11999990201');
  await page.getByRole('button', { name: 'Criar e enviar código' }).click();
  expect(await page.getByRole('checkbox').evaluate((input) => (input as HTMLInputElement).validity.valueMissing)).toBe(true);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Criar e enviar código' }).click();
  await expect(page.getByRole('heading', { name: 'Informe o código' })).toBeVisible();
  await lastCode(request, email, 1);
  await page.getByRole('button', { name: 'Reenviar código' }).click();
  const validCode = await lastCode(request, email, 2);
  await page.getByLabel('Código de confirmação').fill('000000');
  await page.getByRole('button', { name: 'Confirmar e acessar' }).click();
  await expect(page.getByRole('alert')).toContainText(/código inválido|expirado/i);
  await page.getByLabel('Código de confirmação').fill(validCode);
  await page.getByRole('button', { name: 'Confirmar e acessar' }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Cadastro.' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
  await expect(page.getByText('Ainda não há contribuições')).toBeVisible();

  await page.getByRole('button', { name: 'Editar perfil' }).click();
  await page.getByLabel('Nome', { exact: true }).fill('Perfil atualizado E2E');
  await page.getByLabel('Telefone', { exact: true }).fill('11999990203');
  await page.getByRole('button', { name: 'Salvar alterações', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Perfil.' })).toBeVisible();
  await page.getByRole('button', { name: 'Editar perfil' }).click();
  await expect(page.getByLabel('Telefone', { exact: true })).toHaveValue('11999990203');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar meus dados' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('meus-dados.json');
  const exported = await readFile(await file.path(), 'utf8');
  expect(exported).toContain(email);
  expect(exported).not.toMatch(/passwordResetHash|verificationCodeHash|"senha"/);

  const contribution = page.getByRole('region', { name: 'Contribua com a missão' });
  await page.getByRole('button', { name: 'Registrar contribuição', exact: true }).click();
  await contribution.getByLabel('Valor da contribuição').fill('65.73');
  await contribution.getByRole('checkbox').check();
  const saving = page.waitForResponse((response) => response.url().endsWith('/donations/pix'));
  await contribution.getByRole('button', { name: 'Gerar instruções Pix' }).click();
  const { donation } = await (await saving).json();
  expect(donation).toMatchObject({ status: 'PENDING', amount: 65.73 });
  await page.reload();
  const reference = donation.reference.slice(0, 8).toUpperCase();
  const row = page.getByRole('row').filter({ hasText: reference });
  await expect(row).toContainText('65,73');
  await expect(row).toContainText(/Pendente/);
  await screenshot(page, 'portal-fiel-1440');

  const otherToken = await apiToken(request, accounts.other);
  const privateHistory = await request.get(`${api}/api/member/donations`, { headers: { Authorization: `Bearer ${otherToken}` } });
  const otherDonations = await privateHistory.json();
  expect(otherDonations.some((item: { id: string }) => item.id === donation.id)).toBe(false);
  const { token } = await page.evaluate(() => JSON.parse(sessionStorage.getItem('paroquia_session') || '{}'));
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  expect((await request.get(`${api}/api/me`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);

  await openRegistration(page, 'Cadastro duplicado', email, '11999990204');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Criar e enviar código' }).click();
  await expect(page.getByRole('alert')).toContainText(/já está cadastrado/i);
  await page.getByRole('button', { name: /Já possui uma conta/ }).click();
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await page.getByRole('button', { name: /^Enviar código/ }).click();
  await expect(page.getByRole('heading', { name: 'Definir nova senha' })).toBeVisible();
  await page.getByLabel('Código recebido').fill(await lastCode(request, email, 3));
  await page.getByLabel('Nova senha', { exact: true }).fill(resetPassword);
  await page.getByLabel('Repita a nova senha').fill(resetPassword);
  await page.getByRole('button', { name: 'Confirmar nova senha' }).click();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
});

test('fiel confirma por telefone, recupera pelo contato verificado, altera senha e exclui a conta de teste', async ({ page, request }) => {
  await openRegistration(page, 'Telefone E2E', phoneAccount, phone);
  await page.getByLabel('Receber código por').selectOption('SMS');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Criar e enviar código' }).click();
  await expect(page.getByRole('heading', { name: 'Informe o código' })).toBeVisible();
  await page.getByLabel('Código de confirmação').fill(await lastCode(request, phone, 1));
  await page.getByRole('button', { name: 'Confirmar e acessar' }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Telefone.' })).toBeVisible();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();

  await login(page, phoneAccount, '/fiel', 'SenhaIncorreta2026');
  await expect(page.getByRole('alert')).toContainText(/senha inválidos/i);
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await page.getByRole('button', { name: /^Enviar código/ }).click();
  await expect(page.getByRole('heading', { name: 'Definir nova senha' })).toBeVisible();
  await page.getByLabel('Código recebido').fill(await lastCode(request, phone, 2));
  expect(await (await request.get(`${api}/__e2e/messages?to=${encodeURIComponent(phoneAccount)}`)).json()).toEqual([]);
  await page.getByLabel('Nova senha', { exact: true }).fill(resetPassword);
  await page.getByLabel('Repita a nova senha').fill('SenhaDiferente2026');
  await page.getByRole('button', { name: 'Confirmar nova senha' }).click();
  await expect(page.getByRole('alert')).toContainText(/mesma senha/i);
  await page.getByLabel('Repita a nova senha').fill(resetPassword);
  await page.getByRole('button', { name: 'Confirmar nova senha' }).click();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();

  await login(page, phoneAccount, '/fiel', resetPassword);
  await expect(page.getByRole('heading', { name: 'Olá, Telefone.' })).toBeVisible();
  await page.getByRole('button', { name: 'Alterar senha', exact: true }).click();
  await page.getByLabel('Senha atual', { exact: true }).fill(resetPassword);
  await page.getByLabel('Nova senha', { exact: true }).fill(newPassword);
  const repeat = page.getByLabel('Repita a nova senha');
  if (await repeat.isVisible()) await repeat.fill(newPassword);
  const updated = page.waitForResponse((response) => response.url().endsWith('/me/change-password'));
  await page.locator('form').filter({ has: page.getByLabel('Senha atual', { exact: true }) }).getByRole('button', { name: /senha/i }).click();
  expect((await updated).ok()).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  await login(page, phoneAccount, '/fiel', newPassword);
  await expect(page.getByRole('heading', { name: 'Olá, Telefone.' })).toBeVisible();
  await page.getByRole('button', { name: 'Editar perfil' }).click();
  await expect(page.getByLabel('Telefone', { exact: true })).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Excluir minha conta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir minha conta' });
  await dialog.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Excluir minha conta' }).click();
  await dialog.getByLabel('Senha atual').fill(newPassword);
  await dialog.getByRole('button', { name: 'Excluir conta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  await login(page, phoneAccount, '/fiel', newPassword);
  await expect(page.getByRole('alert')).toContainText(/senha inválidos/i);
});

test('fiel perde a sessão revogada em outra janela e continua fora da secretaria', async ({ page, request }) => {
  await login(page, accounts.member, '/secretaria');
  await expect(page.getByRole('alert')).toContainText('Portal do fiel');
  await login(page, accounts.member);
  await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
  const token = await apiToken(request, accounts.member);
  expect((await request.post(`${api}/api/logout`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(204);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText(/sessão/i);
});

test('fiel recupera acesso quando um erro de sessão vem com resposta inutilizável', async ({ page }) => {
  await login(page, accounts.member);
  await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
  await page.route('**/api/me', (route) => route.fulfill({
    status: 401, contentType: 'application/json', body: '{incompleto',
  }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Portal do fiel' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText(/sessão/i);
  await page.unrouteAll({ behavior: 'wait' });
  await login(page, accounts.member);
  await expect(page.getByRole('heading', { name: 'Minhas contribuições' })).toBeVisible();
});
