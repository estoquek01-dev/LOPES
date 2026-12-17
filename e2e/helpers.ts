import type { Page } from '@playwright/test';
import { SENHA_TESTE } from './dados';

export async function entrar(page: Page, login: string, caminho = '/login', esperarSaida = true) {
  await page.goto(caminho);
  await page.getByPlaceholder('nome.sobrenome').fill(login);
  await page.locator('input[type=password]').first().fill(SENHA_TESTE);
  await page.getByRole('button', { name: 'Entrar' }).click();
  if (esperarSaida) await page.waitForURL((u) => !u.pathname.endsWith('/login'));
}
