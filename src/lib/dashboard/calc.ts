/* Cálculos do Dashboard Comercial (SPEC §5.1), iguais aos dash.calc do protótipo. */
export const META_MENSAL = 650000;
/** Subgrupos que não são máquina (vão para OUTROS). */
export const SUBGRUPOS_NAO_MAQUINA = new Set([17, 24, 48, 79, 161, 185, 390, 406, 475, 499, 505, 512, 529]);
/** Balancim fica fora da taxa por subgrupo. */
export const SUBGRUPO_BALANCIM = 246;

export const ehMaquina = (subgrupoCod: number) => !SUBGRUPOS_NAO_MAQUINA.has(Number(subgrupoCod));
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export interface NfMes { mes: string; faturamento: number; diasNoMes: number; diasCobertos: number }
export interface VendaVendedor { mes: string; vendedorCod: number; vendedor: string; valor: number }
export interface VendaSubgrupo { mes: string; subgrupoCod: number; subgrupo: string; maquina: boolean; valor: number }
export interface VendaItem { mes: string; codLocacao: number; valor: number }
export interface Capacidade { codEstoque: number; codLocacao: number | null; item: string; subgrupoCod: number; subgrupo: string; qtdTotal: number; capacidadeMensal: number }

export function mesesEntre(ini: string, fim: string): string[] {
  const out: string[] = [];
  let [y, m] = ini.split('-').map(Number);
  const [yf, mf] = fim.split('-').map(Number);
  while (y < yf || (y === yf && m <= mf)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
export const normalizarPeriodo = (ini: string, fim: string) => (ini > fim ? { ini: fim, fim: ini } : { ini, fim });
export function anterior(mes: string) {
  let [y, m] = mes.split('-').map(Number);
  if (--m < 1) { m = 12; y--; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export type Atalho = 'atual' | 'anterior' | 'ano' | 'anoant' | 'tudo';
export function atalho(nome: Atalho, lista: string[]): [string, string] | null {
  if (!lista.length) return null;
  const ult = lista[lista.length - 1], ano = ult.slice(0, 4), anoAnt = String(Number(ano) - 1);
  if (nome === 'atual') return [ult, ult];
  if (nome === 'anterior') return [anterior(ult), anterior(ult)];
  if (nome === 'ano') return [`${ano}-01`, ult];
  if (nome === 'anoant') return [`${anoAnt}-01`, `${anoAnt}-12`];
  return [lista[0], ult];
}

const noPeriodo = (mes: string, ini: string, fim: string) => mes >= ini && mes <= fim;

export function mesParcial(nf: NfMes[], ini0: string, fim0: string) {
  const { ini, fim } = normalizarPeriodo(ini0, fim0);
  const r = nf.find((x) => noPeriodo(x.mes, ini, fim) && x.diasCobertos < x.diasNoMes);
  return r ? { mes: r.mes, diasCobertos: r.diasCobertos } : null;
}

export function metaPeriodo(nf: NfMes[], ini0: string, fim0: string) {
  const { ini, fim } = normalizarPeriodo(ini0, fim0);
  const meses = mesesEntre(ini, fim).length;
  const faturado = r2(nf.filter((r) => noPeriodo(r.mes, ini, fim)).reduce((s, r) => s + Number(r.faturamento), 0));
  const meta = META_MENSAL * meses;
  return { faturado, meta, falta: Math.max(0, r2(meta - faturado)), percentual: r1pct(faturado, meta), meses };
}

export function faturamentoVendedor(v: VendaVendedor[], ini0: string, fim0: string) {
  const { ini, fim } = normalizarPeriodo(ini0, fim0);
  const tot = new Map<number, { vendedor: string; valor: number }>();
  for (const r of v) {
    if (!noPeriodo(r.mes, ini, fim)) continue;
    const t = tot.get(r.vendedorCod) ?? { vendedor: r.vendedor, valor: 0 };
    t.valor += Number(r.valor);
    tot.set(r.vendedorCod, t);
  }
  return [...tot.values()].map((t) => ({ vendedor: t.vendedor, valor: r2(t.valor) })).filter((r) => r.valor !== 0).sort((a, b) => b.valor - a.valor);
}

export function faturamentoSubgrupo(v: VendaSubgrupo[], ini0: string, fim0: string) {
  const { ini, fim } = normalizarPeriodo(ini0, fim0);
  const tot = new Map<number, { subgrupo: string; valor: number }>();
  let outros = 0;
  for (const r of v) {
    if (!noPeriodo(r.mes, ini, fim)) continue;
    if (r.maquina && ehMaquina(r.subgrupoCod)) {
      const t = tot.get(r.subgrupoCod) ?? { subgrupo: r.subgrupo, valor: 0 };
      t.valor += Number(r.valor);
      tot.set(r.subgrupoCod, t);
    } else outros += Number(r.valor);
  }
  const rows = [...tot.values()].map((t) => ({ subgrupo: t.subgrupo, valor: r2(t.valor), maquina: true })).filter((r) => r.valor !== 0).sort((a, b) => b.valor - a.valor);
  if (r2(outros) !== 0) rows.push({ subgrupo: 'OUTROS', valor: r2(outros), maquina: false });
  return rows;
}

/** Capacidade do período = capacidade mensal × meses (cada mês conta inteiro). */
export function taxaSubgrupo(v: VendaSubgrupo[], cap: Capacidade[], ini0: string, fim0: string) {
  const { ini, fim } = normalizarPeriodo(ini0, fim0);
  const meses = mesesEntre(ini, fim).length;
  const c = new Map<number, { subgrupo: string; cap: number }>();
  for (const r of cap) {
    if (Number(r.subgrupoCod) === SUBGRUPO_BALANCIM) continue;
    const x = c.get(r.subgrupoCod) ?? { subgrupo: r.subgrupo, cap: 0 };
    x.cap += Number(r.capacidadeMensal);
    c.set(r.subgrupoCod, x);
  }
  const fat = new Map<number, number>();
  for (const r of v) if (noPeriodo(r.mes, ini, fim)) fat.set(r.subgrupoCod, (fat.get(r.subgrupoCod) ?? 0) + Number(r.valor));
  return [...c].map(([cod, x]) => {
    const capacidade = r2(x.cap * meses), faturado = r2(fat.get(cod) ?? 0);
    return { subgrupo: x.subgrupo, faturado, capacidade, taxa: r1pct(faturado, capacidade) };
  }).sort((a, b) => b.taxa - a.taxa);
}

export function ocupacaoGeral(taxas: { faturado: number; capacidade: number }[]) {
  const faturado = r2(taxas.reduce((s, r) => s + r.faturado, 0));
  const capacidade = r2(taxas.reduce((s, r) => s + r.capacidade, 0));
  return { faturado, capacidade, taxa: r1pct(faturado, capacidade) };
}

export function top15Itens(cap: Capacidade[], vi: VendaItem[], ini0: string, fim0: string) {
  const { ini, fim } = normalizarPeriodo(ini0, fim0);
  const meses = mesesEntre(ini, fim).length;
  const fat = new Map<number, number>();
  for (const r of vi) if (noPeriodo(r.mes, ini, fim)) fat.set(Number(r.codLocacao), (fat.get(Number(r.codLocacao)) ?? 0) + Number(r.valor));
  return cap.filter((r) => r.codLocacao != null).slice().sort((a, b) => b.capacidadeMensal - a.capacidadeMensal).slice(0, 15).map((r) => {
    const capacidade = r2(r.capacidadeMensal * meses), faturado = r2(fat.get(Number(r.codLocacao)) ?? 0);
    return { item: r.item, quantidade: Number(r.qtdTotal), capacidade, faturado, taxa: r1pct(faturado, capacidade) };
  });
}

/** Códigos de locação do top 15 (usados pela rotina para buscar vendas por item). */
export const codigosTop15 = (cap: Capacidade[]) =>
  cap.filter((r) => r.codLocacao != null).slice().sort((a, b) => b.capacidadeMensal - a.capacidadeMensal).slice(0, 15).map((r) => r.codLocacao!);
