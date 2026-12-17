import type { Locator, Page } from 'playwright';
import { ErroTecnicon } from '../adapter';

/**
 * Limpa o valor que o Tecnicon pré-preenche (CR 40, Local 1, CIOF 994 — §7.4), digita o valor certo,
 * sai do campo com Tab e confere. Tenta de novo uma vez; se ainda não bater, falha sem salvar.
 */
export async function preencherConferindo(campo: Locator, valor: string | number, nome: string) {
  const v = String(valor);
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    await campo.click();
    await campo.press('ControlOrMeta+A');
    await campo.press('Backspace');
    await campo.fill('');
    await campo.pressSequentially(v);
    await campo.press('Tab');
    if ((await campo.inputValue()).trim() === v) return;
  }
  throw new ErroTecnicon(`Campo ${nome} ficou "${(await campo.inputValue()).trim()}" em vez de "${v}"`);
}

/** Aceita "Deseja atualizar o estoque?", aviso de NF e afins, guardando o texto (§7.1, armadilha 6). */
export function aceitarDialogos(page: Page, mensagens: string[] = []) {
  page.on('dialog', (d) => { mensagens.push(d.message()); d.accept().catch(() => {}); });
  return mensagens;
}

/** Texto do relatório: textarea dentro do shadow root de #mmRelatorio (§7.4, armadilha 7). */
export async function lerTextoRelatorio(page: Page, host = '#mmRelatorio'): Promise<string> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    const ta = el?.shadowRoot?.querySelector('textarea') as HTMLTextAreaElement | null;
    return ta?.value ?? '';
  }, host);
}

export function campoPorRotulo(page: Page, rotulo: string): Locator {
  return page.getByLabel(rotulo, { exact: true }).first();
}
