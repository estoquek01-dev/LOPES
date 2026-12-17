const TZ = 'America/Sao_Paulo';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fQ = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const fP = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fMi = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const f0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** R$ 1.234,56 */
export const brl = (v: number | null | undefined) => fBRL.format(Number(v) || 0);
/** Quantidade com até 3 casas, sem zeros à direita. */
export const qf = (v: number | null | undefined) => fQ.format(Number(v) || 0);
/** 48,7% */
export const pct = (v: number | null | undefined) => fP.format(Number(v) || 0) + '%';
/** Formato curto dos eixos: R$ 1,2 mi · R$ 650 mil · R$ 800 */
export function curto(v: number): string {
  const a = Math.abs(v), s = v < 0 ? '-' : '';
  if (a >= 1e6) return `${s}R$ ${fMi.format(a / 1e6)} mi`;
  if (a >= 1e3) return `${s}R$ ${f0.format(a / 1e3)} mil`;
  return `${s}R$ ${f0.format(a)}`;
}

function partes(d: Date | string) {
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(d));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { dd: g('day'), mm: g('month'), yyyy: g('year'), hh: g('hour'), mi: g('minute') };
}
/** dd/mm hh:mm (fuso SP) */
export function dataBR(d: Date | string | null | undefined): string {
  if (!d) return '';
  const p = partes(d);
  return `${p.dd}/${p.mm} ${p.hh}:${p.mi}`;
}
/** dd/mm/aaaa hh:mm (fuso SP) */
export function dataHoraBR(d: Date | string | null | undefined): string {
  if (!d) return '';
  const p = partes(d);
  return `${p.dd}/${p.mm}/${p.yyyy} ${p.hh}:${p.mi}`;
}
/** hh:mm (fuso SP) */
export function hora(d: Date | string | null | undefined): string {
  if (!d) return '';
  const p = partes(d);
  return `${p.hh}:${p.mi}`;
}
/** "2026-12" → "dez/2026" */
export function rotuloMes(mes: string): string {
  const [y, m] = mes.split('-');
  return `${MESES[Number(m) - 1]}/${y}`;
}
