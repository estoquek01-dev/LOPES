import { test, expect } from '@playwright/test';
import { entrar } from './helpers';

test('perfil consumo: sem aba OS abertas, retirador travado, sem Alterar, só as próprias', async ({ page }) => {
  await entrar(page, 'juliano.grando');
  await expect(page.getByRole('heading', { name: 'Retirar peças' })).toBeVisible();
  await expect(page.getByRole('button', { name: /OS abertas/ })).toHaveCount(0);
  const sel = page.locator('select').first();
  await expect(sel).toBeDisabled();
  await expect(sel.locator('option:checked')).toHaveText('JULIANO RIBEIRO GRANDO');
  await page.getByPlaceholder('Ex.: 85397').fill('34');
  await page.getByRole('button', { name: 'EPI', exact: true }).click();
  await page.getByRole('button', { name: '➕ Adicionar ao carrinho' }).click();
  await page.getByRole('button', { name: 'Enviar todas as retiradas' }).click();
  await expect(page.getByText('1 retirada(s) enviada(s)')).toBeVisible();
  await expect(page.locator('.it')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Alterar' })).toHaveCount(0);
});

test('não existe destino Ferramentas/1005', async ({ page }) => {
  await entrar(page, 'junior.muller');
  await expect(page.locator('#__next, body').getByRole('button', { name: /Ferramentas/ })).toHaveCount(0);
  await expect(page.locator('.chips').first().locator('button')).toHaveText(['Máquina', 'Consumíveis', 'EPI', 'Manut. veículos']);
});

test('estoque: carrinho com 3 itens, disponível com OS aberta, alterar e OS abertas', async ({ page }) => {
  await entrar(page, 'junior.muller');
  await page.getByPlaceholder('Ex.: 85397').fill('33');
  // saldo 9 − 2 na OS 900
  await expect(page.getByTestId('peca-info')).toContainText('Disponível: 7 UN');
  await expect(page.getByTestId('peca-info')).toContainText('(2 em OS abertas, ainda não baixados)');
  await page.locator('input[type=number]').first().fill('8');
  await page.getByRole('button', { name: 'Consumíveis' }).click();
  await page.getByRole('button', { name: '➕ Adicionar ao carrinho' }).click();
  await expect(page.getByText('Saldo insuficiente: disponível 7 UN.')).toBeVisible();

  await page.locator('input[type=number]').first().fill('1');
  await page.getByRole('button', { name: '➕ Adicionar ao carrinho' }).click();
  await page.getByPlaceholder('Ex.: 85397').fill('34');
  await page.getByRole('button', { name: '➕ Adicionar ao carrinho' }).click();
  await page.getByPlaceholder('Ex.: 85397').fill('33');
  await page.getByRole('button', { name: 'Máquina' }).click();
  await page.getByPlaceholder(/Código, patrimônio ou nome/).fill('PTA001');
  await page.getByPlaceholder(/Código, patrimônio ou nome/).blur();
  await expect(page.getByText('Esta máquina já tem a OS 900 aberta')).toBeVisible();
  await page.getByRole('button', { name: '➕ Adicionar ao carrinho' }).click();
  await expect(page.locator('.cart .cn')).toHaveText('3');
  await page.getByRole('button', { name: 'Enviar todas as retiradas' }).click();
  await expect(page.getByText('3 retirada(s) enviada(s)')).toBeVisible();

  await page.getByRole('button', { name: 'Alterar' }).first().click();
  await page.locator('.modal input[type=number]').fill('0');
  await page.locator('.modal select').selectOption('Erro de preenchimento');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Item removido')).toBeVisible();
  await expect(page.locator('.bd.Removido')).toHaveCount(1);

  await page.getByRole('button', { name: /OS abertas/ }).click();
  await expect(page.getByText('Itens aguardando lançamento')).toBeVisible();
  await expect(page.locator('.note.info').first()).toContainText('Às 18h10 começa a conferência do estoque');
  await expect(page.getByRole('button', { name: 'Confirmar retirada' })).toHaveCount(0);
  await expect(page.locator('.os').first()).toContainText('OS 900');
});

test('primeiro acesso pede troca de senha', async ({ page }) => {
  await entrar(page, 'lucas.uzeika', '/login', false);
  await expect(page.getByRole('heading', { name: 'Trocar senha' })).toBeVisible();
});

test('screenshots 1280 e 390', async ({ page }) => {
  await entrar(page, 'junior.muller');
  await expect(page.getByRole('heading', { name: 'Retiradas de hoje' })).toBeVisible();
  await page.screenshot({ path: 'test-results/consumo-1280.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/consumo-390.png', fullPage: true });
});
