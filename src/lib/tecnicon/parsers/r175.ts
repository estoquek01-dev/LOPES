import { numBR, r2 } from '../numero';
import { RelatorioInvalido } from './erro';

// Linha de nota: data + nº da NF no começo. Não exige tipo V/P: a devolução do relatório real vem sem TIPO e sem SER,
// com valor negativo (diverge do §7.5, que descrevia só V/P).
const ABRE = /^(\d\d\/\d\d\/\d{4})\s+\d+\s/;
const DIA = /TOTAL DO DIA:\s+(-?[\d.]+,\d\d)/;
const GERAL = /TOTAL GERAL:\s+(-?[\d.]+,\d\d)/;

/** 175 – Resumo NF Saída por Período. Σ TOTAL DO DIA deve bater com TOTAL GERAL (diferença < R$ 0,02). */
export function parse175(txt: string): { dias: { data: string; valor: number }[]; totalGeral: number } {
  const dias: { data: string; valor: number }[] = [];
  let aberto: string | null = null, total: number | null = null;
  for (const linha of txt.split(/\r?\n/)) {
    const a = linha.match(ABRE);
    if (a) { const [d, m, y] = a[1].split('/'); aberto = `${y}-${m}-${d}`; continue; }
    const td = linha.match(DIA);
    if (td) {
      if (!aberto) throw new RelatorioInvalido('175', 'TOTAL DO DIA sem dia aberto');
      dias.push({ data: aberto, valor: numBR(td[1]) });
      aberto = null;
      continue;
    }
    const tg = linha.match(GERAL);
    if (tg) total = numBR(tg[1]);
  }
  if (total == null) throw new RelatorioInvalido('175', 'TOTAL GERAL não encontrado');
  const soma = r2(dias.reduce((s, d) => s + d.valor, 0));
  if (Math.abs(soma - total) >= 0.02) throw new RelatorioInvalido('175', `Σ TOTAL DO DIA = ${soma}, TOTAL GERAL = ${total}`);
  return { dias, totalGeral: total };
}

export function resumo175PorMes(dias: { data: string; valor: number }[]) {
  const m = new Map<string, { faturamento: number; dias: Set<string> }>();
  for (const d of dias) {
    const k = d.data.slice(0, 7);
    const x = m.get(k) ?? { faturamento: 0, dias: new Set<string>() };
    x.faturamento += d.valor;
    x.dias.add(d.data);
    m.set(k, x);
  }
  return [...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([mes, x]) => ({ mes, faturamento: r2(x.faturamento), diasFaturados: x.dias.size }));
}
