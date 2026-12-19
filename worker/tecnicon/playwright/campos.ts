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

/** Diálogos que o fluxo do Tecnicon realmente pede (§7.3). Qualquer outro texto é recusado. */
export const DIALOGOS_PERMITIDOS: RegExp[] = [
  /Deseja atualizar o estoque/i,
  /Processamento conclu[ií]do/i,
  /sequencial:\s*\d+[\s\S]*N[º°o]\s*\d+/i,                 // aviso da NF do consumo interno
  /Fechamento da OS realizado com Sucesso/i,
];

/**
 * Aceita só os diálogos esperados (§7.1, armadilha 6) e recusa (dismiss) todos os outros — por exemplo
 * "Deseja excluir o registro?". O texto de todos fica em `registro`; os recusados também em `recusados`.
 */
export function aceitarDialogos(page: Page, registro: string[] = [], permitidos: RegExp[] = DIALOGOS_PERMITIDOS, recusados: string[] = []) {
  page.on('dialog', (d) => {
    const msg = d.message();
    registro.push(msg);
    if (permitidos.some((r) => r.test(msg))) d.accept().catch(() => {});
    else { recusados.push(msg); d.dismiss().catch(() => {}); }
  });
  return registro;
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

/** Localizador a partir de um seletor de ./seletores.ts; " || " separa alternativas (css e text não podem ir numa vírgula só). */
export function alvo(page: Page, seletor: string): Locator {
  const [primeiro, ...resto] = seletor.split(/\s*\|\|\s*/);
  return resto.reduce((l, s) => l.or(page.locator(s)), page.locator(primeiro));
}
