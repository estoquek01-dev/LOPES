import { numBR, r2 } from '../numero';
import { RelatorioInvalido } from './erro';

export interface Linha2620 { mes: string; vendedorCod: number; vendedor: string; subgrupoCod: number; subgrupo: string; codLocacao: number; valor: number }

const VEND = /^VENDEDOR:\s+(\d+)\s+(.*)$/;
const SUB = /^SUB-GRUPO:\s+(\d+)\s+(.*)$/;
const TOT_VEND = /^TOTAL DO VENDEDOR\s+\S+\s+(-?[\d.]+,\d\d)/;
const TOT_SUB = /^TOTAL DO SUB-GRUPO\s+\S+\s+(-?[\d.]+,\d\d)/;
const TOT_GERAL = /^TOTAL GERAL:?\s+\S+\s+(-?[\d.]+,\d\d)/;
const ITEM = /(\d\d)\/(\d\d)\/(\d{4})\s+(\d+)\s+(\d+)\s+(.*?)\s+(-?[\d.]+,\d+)\s+(-?[\d.]+,\d\d)(\s+-?[\d.]+,\d+)?\s*$/;

const difere = (a: number, b: number) => Math.abs(r2(a) - r2(b)) >= 0.02;

/** 2620 – Vendas por Marca/Vendedor/Subgrupo/Família/Cliente, com todas as validações do §7.5. */
export function parse2620(txt: string) {
  const linhas: Linha2620[] = [];
  let vend: { cod: number; nome: string; soma: number } | null = null;
  let sub: { cod: number; nome: string; soma: number } | null = null;
  let total: number | null = null;
  for (const bruta of txt.split(/\r?\n/)) {
    const linha = bruta.trim();
    let m: RegExpMatchArray | null;
    if ((m = linha.match(VEND))) {
      if (/ A \d+ FILIAL/.test(linha)) continue;
      vend = { cod: Number(m[1]), nome: m[2].trim(), soma: 0 };
      sub = null;
    } else if ((m = linha.match(SUB))) {
      sub = { cod: Number(m[1]), nome: m[2].trim(), soma: 0 };
    } else if ((m = linha.match(TOT_SUB))) {
      if (!sub) throw new RelatorioInvalido('2620', 'TOTAL DO SUB-GRUPO sem sub-grupo');
      if (difere(sub.soma, numBR(m[1]))) throw new RelatorioInvalido('2620', `sub-grupo ${sub.cod} do vendedor ${vend?.cod}: linhas somam ${r2(sub.soma)}, subtotal ${numBR(m[1])}`);
      sub = null;
    } else if ((m = linha.match(TOT_VEND))) {
      if (!vend) throw new RelatorioInvalido('2620', 'TOTAL DO VENDEDOR sem vendedor');
      if (difere(vend.soma, numBR(m[1]))) throw new RelatorioInvalido('2620', `vendedor ${vend.cod}: linhas somam ${r2(vend.soma)}, subtotal ${numBR(m[1])}`);
      vend = null;
    } else if ((m = linha.match(TOT_GERAL))) {
      total = numBR(m[1]);
    } else if ((m = linha.match(ITEM))) {
      if (!vend || !sub) throw new RelatorioInvalido('2620', `linha de item fora de vendedor/sub-grupo: "${linha.slice(0, 60)}"`);
      const valor = numBR(m[8]);
      vend.soma += valor;
      sub.soma += valor;
      linhas.push({ mes: `${m[3]}-${m[2]}`, vendedorCod: vend.cod, vendedor: vend.nome, subgrupoCod: sub.cod, subgrupo: sub.nome, codLocacao: Number(m[5]), valor });
    }
  }
  if (total == null) throw new RelatorioInvalido('2620', 'TOTAL GERAL não encontrado');
  const soma = linhas.reduce((s, l) => s + l.valor, 0);
  if (difere(soma, total)) throw new RelatorioInvalido('2620', `Σ linhas = ${r2(soma)}, TOTAL GERAL = ${total}`);

  const agrupa = <K extends string>(chave: (l: Linha2620) => string, monta: (l: Linha2620) => Record<K, string | number>) => {
    const mp = new Map<string, Record<string, string | number> & { valor: number }>();
    for (const l of linhas) {
      const k = chave(l);
      const x = mp.get(k) ?? { ...monta(l), valor: 0 };
      x.valor = r2(x.valor + l.valor);
      mp.set(k, x);
    }
    return [...mp.values()];
  };
  const porVendedor = agrupa((l) => `${l.vendedorCod}|${l.mes}`, (l) => ({ mes: l.mes, vendedorCod: l.vendedorCod, vendedor: l.vendedor })) as { mes: string; vendedorCod: number; vendedor: string; valor: number }[];
  const porSubgrupo = agrupa((l) => `${l.subgrupoCod}|${l.mes}`, (l) => ({ mes: l.mes, subgrupoCod: l.subgrupoCod, subgrupo: l.subgrupo })) as { mes: string; subgrupoCod: number; subgrupo: string; valor: number }[];
  const porItem = agrupa((l) => `${l.codLocacao}|${l.mes}`, (l) => ({ mes: l.mes, codLocacao: l.codLocacao })) as { mes: string; codLocacao: number; valor: number }[];
  const sv = r2(porVendedor.reduce((s, x) => s + x.valor, 0)), ss = r2(porSubgrupo.reduce((s, x) => s + x.valor, 0));
  if (difere(sv, total) || difere(ss, total)) throw new RelatorioInvalido('2620', `Σ vendedores ${sv} / Σ sub-grupos ${ss} ≠ TOTAL GERAL ${total}`);
  return { linhas, porVendedor, porSubgrupo, porItem, totalGeral: total };
}
