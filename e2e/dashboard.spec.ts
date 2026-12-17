import { test, expect } from '@playwright/test';
import { entrar } from './helpers';

test('perfil consumo não acessa o dashboard', async ({ page }) => {
  await entrar(page, 'juliano.grando');
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/consumo$/);
  const r = await page.request.get('/api/dashboard');
  expect(r.status()).toBe(403);
});

test('dashboard: meta do mês, atalhos e filtro invertido', async ({ page }) => {
  await entrar(page, 'gustavo.escher', '/dashboard/login');
  await expect(page.getByText('Comercial K3 Locações')).toBeVisible();
  await expect(page.locator('.k3-resumo')).toContainText('Em dez/2026 (dados até o dia 17), o faturamento foi de R$ 325.000,00, 50,0% da meta.');
  await expect(page.locator('.k3-big')).toHaveText('50,0%');
  await page.getByRole('button', { name: 'Tudo' }).click();
  await expect(page.locator('.k3-resumo')).toContainText('nov/2026 a dez/2026');
  await expect(page.locator('.k3-legenda')).toContainText('Meta do período (2 meses)R$ 1.300.000,00');
  await expect(page.getByRole('button', { name: 'Tudo' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Mês inicial').selectOption('2026-12');
  await page.getByLabel('Mês final').selectOption('2026-11');
  await expect(page.locator('.k3-resumo')).toContainText('nov/2026 a dez/2026');
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.locator('.k3-big')).toHaveText('107,7%');
  await page.screenshot({ path: 'test-results/dashboard-1280.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/dashboard-390.png', fullPage: true });
});
