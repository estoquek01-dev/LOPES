import { numBR } from '../numero';
import { RelatorioInvalido } from './erro';

export interface Item2304 { cod: number; referencia: string; descricao: string; qtd: number; un: string }

const ITEM = /^\s+(\d+)\s+(.*?)\s+(-?[\d.]+,\d{3})\s+_+\s*(\S*)/;

/** 2304 – Auxílio ao Inventário (SPEC §7.5). Lança RelatorioInvalido se o nº de itens ≠ TOTAL GERAL. */
export function parse2304(txt: string): { itens: Item2304[]; totalGeral: number } {
  const itens: Item2304[] = [];
  let colRef = -1, colDesc = -1, total: number | null = null;
  for (const linha of txt.split(/\r?\n/)) {
    if (/\bPRODUTO\b/.test(linha) && linha.includes('REFERENCIA') && linha.includes('DESCRICAO')) {
      colRef = linha.indexOf('REFERENCIA');
      colDesc = linha.indexOf('DESCRICAO');
      continue;
    }
    const tg = linha.match(/TOTAL GERAL:\s*([\d.]+)/);
    if (tg) { total = Number(tg[1].replace(/\./g, '')); continue; }
    const m = linha.match(ITEM);
    if (!m) continue;
    if (colRef < 0) throw new RelatorioInvalido('2304', 'cabeçalho de colunas não encontrado');
    const fimTexto = linha.indexOf(m[3], linha.indexOf(m[2]) + m[2].length - 1);
    const referencia = linha.slice(colRef, colDesc).trim();
    const descricao = linha.slice(colDesc, fimTexto).replace(/\s+/g, ' ').trim();
    itens.push({ cod: Number(m[1]), referencia, descricao, qtd: numBR(m[3]), un: m[4] });
  }
  if (total == null) throw new RelatorioInvalido('2304', 'TOTAL GERAL não encontrado');
  if (itens.length !== total) throw new RelatorioInvalido('2304', `${itens.length} itens lidos, TOTAL GERAL diz ${total}`);
  return { itens, totalGeral: total };
}
