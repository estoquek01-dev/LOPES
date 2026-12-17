import { test, expect } from '@playwright/test';
import { entrar } from './helpers';

test('admin gera token e libera a conferência; estoquista confirma e libera a OS', async ({ page }) => {
  await entrar(page, 'taina.bloss');
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Gerar token do dia' }).click();
  await expect(page.getByText('Token do dia gerado.')).toBeVisible();
  const token = (await page.locator('span', { hasText: /^\d{6}$/ }).first().textContent())!.trim();
  await page.getByRole('button', { name: 'Liberar conferência agora' }).click();
  await expect(page.getByText('Conferência liberada antes das 18h10 hoje.')).toBeVisible();

  await page.goto('/consumo');
  await page.getByRole('button', { name: /OS abertas/ }).click();
  await expect(page.getByText('Conferência do estoque.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar retirada' }).first().click();
  await expect(page.getByText('Digite o token de confirmação.')).toBeVisible();
  await page.getByPlaceholder('000000').fill('000000' === token ? '111111' : '000000');
  await page.getByRole('button', { name: 'Confirmar retirada' }).first().click();
  await expect(page.getByText('Token inválido para este usuário. Solicite o token correto ao responsável.')).toBeVisible();
  await page.getByPlaceholder('000000').fill(token);
  await page.getByRole('button', { name: 'Confirmar retirada' }).first().click();
  await expect(page.getByText('Retirada confirmada')).toBeVisible();
  await expect(page.locator('.os').first()).toContainText('Pronta para fechar');
  await page.getByRole('button', { name: /Finalizar e liberar baixas confirmadas \(1\)/ }).click();
  await page.getByRole('button', { name: 'Liberar 1 OS' }).click();
  await expect(page.getByText(/Baixas liberadas às .* OS 900/)).toBeVisible();
  await expect(page.locator('.os').first()).toContainText('Liberada para fechamento');
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);

  await page.goto('/admin');
  await page.getByRole('button', { name: 'Voltar ao horário normal' }).click();
  await expect(page.getByText('Conferência abre às 18h10.')).toBeVisible();
});

test('perfil sem admin não abre a administração', async ({ page }) => {
  await entrar(page, 'junior.muller');
  const r = await page.request.get('/api/admin/estado');
  expect(r.status()).toBe(403);
});
