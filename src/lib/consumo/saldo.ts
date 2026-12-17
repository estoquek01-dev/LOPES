import type { OsAbertaV, PedidoV } from './tipos';

export interface SaldoCtx {
  /** Saldo do relatório 2304 (local 16), sem desconto. */
  saldos: Record<number, number>;
  osAbertas: Pick<OsAbertaV, 'itens'>[];
  pedidos: (Pick<PedidoV, 'tipo' | 'codigo' | 'qtd' | 'status'> & Partial<Pick<PedidoV, 'qtdAnterior' | 'qtdNova'>>)[];
  carrinho: { codigo: number; qtd: number }[];
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Itens já lançados em OS abertas: o Tecnicon só baixa o estoque quando a OS é fechada. */
export function emOSAberta(osAbertas: SaldoCtx['osAbertas'], cod: number) {
  return r3(osAbertas.reduce((s, o) => s + o.itens.filter((i) => i.codigo === cod).reduce((t, i) => t + (Number(i.qtd) || 0), 0), 0));
}

/**
 * Quanto um pedido pendente (Aguardando/Processando) segura do estoque: a qtd de um consumo,
 * ou só o aumento de uma alteração (qtdNova − qtdAnterior); diminuição não libera antes de lançar.
 */
export function qtdReservada(p: SaldoCtx['pedidos'][number]) {
  if (p.status !== 'Aguardando' && p.status !== 'Processando') return 0;
  if (p.tipo === 'consumo') return Number(p.qtd) || 0;
  if (p.tipo === 'alteracao') return Math.max(0, (Number(p.qtdNova) || 0) - (Number(p.qtdAnterior) || 0));
  return 0;
}

export function reservado(pedidos: SaldoCtx['pedidos'], carrinho: SaldoCtx['carrinho'], cod: number) {
  const db = pedidos.filter((p) => p.codigo === cod).reduce((s, p) => s + qtdReservada(p), 0);
  const cart = carrinho.filter((c) => c.codigo === cod).reduce((s, c) => s + (Number(c.qtd) || 0), 0);
  return r3(db + cart);
}

/** disponível = saldo 2304 − OS abertas − pedidos Aguardando/Processando − carrinho (§4.1). */
export function detalheDisponivel(ctx: SaldoCtx, cod: number) {
  const base = Number(ctx.saldos[cod] ?? 0);
  const emOS = emOSAberta(ctx.osAbertas, cod);
  const res = reservado(ctx.pedidos, ctx.carrinho, cod);
  return { base, emOS, reservado: res, disponivel: r3(base - emOS - res) };
}

export const disponivel = (ctx: SaldoCtx, cod: number) => detalheDisponivel(ctx, cod).disponivel;
