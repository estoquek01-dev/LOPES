/* Capturas da sondagem: PNG + HTML sem credenciais + contagem dos seletores de ./seletores.ts na tela.
   A pasta de saída (sondagem/) fica fora do git: tem dados reais da K3. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from 'playwright';
import { BOTOES, CAMPOS, LOGIN } from './seletores';
import { alvo } from './campos';

/** Troca qualquer ocorrência (sem diferenciar maiúsculas) dos segredos (usuário/senha) por *** — só com valores de 3+ caracteres. */
export function limpar(texto: string, segredos: string[]) {
  let out = texto;
  for (const s of segredos) if (s && s.length >= 3) out = out.replace(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***');
  return out;
}

/** HTML da tela com o valor atual dos campos; `value` de senha e usuário removido, e usuário/senha apagados do texto. */
export async function htmlSanitizado(page: Page, segredos: string[]): Promise<string> {
  const html = await page.evaluate(([selSenha, selUsuario]) => {
    const raiz = document.documentElement.cloneNode(true) as HTMLElement;
    const vivos = Array.from(document.querySelectorAll('input, textarea, select')) as Array<HTMLInputElement>;
    const copias = Array.from(raiz.querySelectorAll('input, textarea, select')) as Array<HTMLInputElement>;
    const sensiveis = new Set([...Array.from(document.querySelectorAll(selSenha)), ...Array.from(document.querySelectorAll(selUsuario))]);
    vivos.forEach((el, i) => {
      const c = copias[i];
      if (!c) return;
      if (el.type === 'password' || sensiveis.has(el)) { c.removeAttribute('value'); if (c.tagName === 'TEXTAREA') c.textContent = ''; return; }
      if (c.tagName === 'TEXTAREA') c.textContent = el.value; else c.setAttribute('value', el.value);
    });
    return '<!doctype html>\n' + raiz.outerHTML;
  }, ['input[type="password"]', LOGIN.usuario]);
  return limpar(html, segredos);
}

/** Quantos elementos casam com cada botão e cada rótulo de campo na tela atual (0 = seletor a ajustar). */
export async function contarSeletores(page: Page): Promise<Array<{ nome: string; qtd: number }>> {
  const out: Array<{ nome: string; qtd: number }> = [];
  for (const [k, sel] of Object.entries(BOTOES)) out.push({ nome: `BOTOES.${k}`, qtd: await alvo(page, sel).count().catch(() => -1) });
  for (const [k, rot] of Object.entries(CAMPOS)) out.push({ nome: `CAMPOS.${k} (${rot})`, qtd: await page.getByLabel(rot, { exact: true }).count().catch(() => -1) });
  return out;
}

export async function salvarCaptura(page: Page, pasta: string, nome: string, segredos: string[]) {
  await mkdir(pasta, { recursive: true });
  const seguro = nome.replace(/[^\w.-]+/g, '_');
  await page.screenshot({ path: path.join(pasta, `${seguro}.png`), fullPage: true, mask: [page.locator('input[type="password"]'), page.locator(LOGIN.usuario)] }).catch(() => {});
  await writeFile(path.join(pasta, `${seguro}.html`), await htmlSanitizado(page, segredos));
  return { arquivo: seguro, contagens: await contarSeletores(page) };
}
