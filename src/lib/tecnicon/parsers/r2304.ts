import { numBR } from '../numero';
import { RelatorioInvalido } from './erro';

export interface Item2304 { cod: number; referencia: string; descricao: string; qtd: number; un: string }

const ITEM = /^\s+(\d+)\s+(.*?)\s+(-?[\d.]+,\d{3})\s+_+\s*(\S*)/;

const LOCAL_FAIXA = /LOCAL ESTOQUE:\s*(\d+)\s+A\s+(\d+)/;
const LOCAL_ANTIGO = /^\s*LOCAL:\s*(\d+)\b/;

/**
 * 2304 – Auxílio ao Inventário (SPEC §7.5). Lança RelatorioInvalido se o nº de itens ≠ TOTAL GERAL
 * ou se o local impresso no relatório difere de `opts.local` (sem linha de local, não há como conferir).
 * No PDF real a referência e a descrição não ficam nas colunas do cabeçalho: separa por 2+ espaços.
 */
export function parse2304(txt: string, opts: { local?: number } = {}): { itens: Item2304[]; totalGeral: number; local: number | null } {
  const itens: Item2304[] = [];
  let colRef = -1, colDesc = -1, total: number | null = null, local: number | null = null;
  for (const linha of txt.split(/\r?\n/)) {
    if (/\bPRODUTO\b/.test(linha) && linha.includes('REFERENCIA') && linha.includes('DESCRICAO')) {
      colRef = linha.indexOf('REFERENCIA');
      colDesc = linha.indexOf('DESCRICAO');
      continue;
    }
    const lf = linha.match(LOCAL_FAIXA);
    if (lf) {
      if (lf[1] !== lf[2]) throw new RelatorioInvalido('2304', `faixa de locais ${lf[1]} a ${lf[2]} no relatório`);
      local = Number(lf[1]);
      continue;
    }
    const la = linha.match(LOCAL_ANTIGO);
    if (la) { local = Number(la[1]); continue; }
    const tg = linha.match(/TOTAL GERAL:\s*([\d.]+)/);
    if (tg) { total = Number(tg[1].replace(/\./g, '')); continue; }
    const m = linha.match(ITEM);
    if (!m) continue;
    if (colRef < 0) throw new RelatorioInvalido('2304', 'cabeçalho de colunas não encontrado');
    const partes = m[2].trim().split(/\s{2,}/);
    let referencia: string, descricao: string;
    if (partes.length >= 2 && /\s/.test(partes[0])) {
      // referência não tem espaço: primeiro pedaço com mais de um termo já é descrição (item sem referência)
      referencia = '';
      descricao = partes.join(' ');
    } else if (partes.length >= 2) {
      referencia = partes[0];
      descricao = partes.slice(1).join(' ');
    } else {
      // Um só pedaço: nunca corta dentro de uma palavra. Só separa referência/descrição se houver
      // um espaço simples colado na coluna DESCRICAO e à esquerda dele houver um único termo.
      const parte = partes[0];
      const ini = linha.indexOf(parte, linha.indexOf(m[1]) + m[1].length);
      let corte = -1;
      for (let i = parte.length - 1; i > 0; i--) {
        if (parte[i] === ' ' && ini + i <= colDesc + 1) { corte = i; break; }
      }
      const esq = corte > 0 ? parte.slice(0, corte).trim() : '';
      const dir = corte > 0 ? parte.slice(corte + 1).trim() : '';
      if (esq && dir && !/\s/.test(esq) && ini <= colRef + 6 && ini + corte + 1 >= colDesc - 1) {
        referencia = esq;
        descricao = dir;
      } else {
        referencia = '';
        descricao = parte;
      }
    }
    itens.push({ cod: Number(m[1]), referencia, descricao: descricao.replace(/\s+/g, ' ').trim(), qtd: numBR(m[3]), un: m[4] });
  }
  if (total == null) throw new RelatorioInvalido('2304', 'TOTAL GERAL não encontrado');
  if (opts.local != null && local != null && local !== opts.local) throw new RelatorioInvalido('2304', `local ${local} no relatório, esperado ${opts.local}`);
  if (itens.length !== total) throw new RelatorioInvalido('2304', `${itens.length} itens lidos, TOTAL GERAL diz ${total}`);
  return { itens, totalGeral: total, local };
}
