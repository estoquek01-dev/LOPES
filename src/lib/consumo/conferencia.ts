import type { FechamentoOs, FechamentoV, OsAbertaV, OsItemV } from './tipos';

export type ItemChave = OsItemV & { key: string };
export interface Grupo { os: OsAbertaV | null; pend: unknown[] }

/** Chave {dia}_{OS}_{código}_{n}, n = ocorrência do código na OS. */
export function itensComChave(dia: string, os: Pick<OsAbertaV, 'numero' | 'itens'>): ItemChave[] {
  const occ: Record<string, number> = {};
  return os.itens.map((i) => {
    const k0 = `${os.numero}_${i.codigo}`;
    occ[k0] = (occ[k0] ?? 0) + 1;
    return { ...i, key: `${dia}_${k0}_${occ[k0]}`.replace(/[^\w-]/g, '') };
  });
}

export function statusConf(dia: string, g: Grupo, conf: { has(k: string): boolean }) {
  if (!g.os) return { ok: false, motivo: 'OS ainda não aberta no Tecnicon', n: 0, t: 0 };
  const it = itensComChave(dia, g.os);
  const n = it.filter((i) => conf.has(i.key)).length;
  if (g.pend.length) return { ok: false, motivo: 'Tem item aguardando lançamento', n, t: it.length };
  if (!it.length) return { ok: false, motivo: 'OS sem itens', n: 0, t: 0 };
  return { ok: n === it.length, motivo: n === it.length ? '' : `Faltam ${it.length - n} item(ns) a confirmar`, n, t: it.length };
}

/** Liberada só se a lista liberada tem pelo menos tantos itens quanto a OS tem agora (regra 3). */
export function jaLiberada(os: Pick<OsAbertaV, 'numero' | 'itens'> | null, f: FechamentoV | null) {
  if (!os || !f || f.status !== 'Liberado') return false;
  const l = f.os.find((x) => x.numero === os.numero);
  return !!l && l.itens.length >= os.itens.length;
}

/** OS prontas para liberar agora, já no formato gravado no fechamento. */
export function osParaLiberar(dia: string, grupos: Grupo[], conf: Map<string, string>, f: FechamentoV | null): FechamentoOs[] {
  return grupos
    .filter((g) => g.os && statusConf(dia, g, conf).ok && !jaLiberada(g.os, f))
    .map((g) => ({
      numero: g.os!.numero, cmaq: g.os!.cmaq, maquina: g.os!.maquina,
      itens: itensComChave(dia, g.os!).map((i) => ({ codigo: i.codigo, produto: i.produto, qtd: Number(i.qtd), confPor: conf.get(i.key) ?? '' })),
    }));
}

/** Liberar de novo não apaga as liberações anteriores (regra 2). */
export function mesclarLiberacao(
  ant: FechamentoV | null,
  prontas: FechamentoOs[],
  c: { dia: string; agora: string; por: { c: number; n: string } },
): FechamentoV {
  const anteriores = ant?.status === 'Liberado' ? ant.os.filter((x) => !prontas.some((p) => p.numero === x.numero)) : [];
  const historico = [...(ant?.historico ?? [])];
  if (ant) historico.push({ status: ant.status, liberadoEm: ant.liberadoEm, os: ant.os.map((o) => o.numero), resultado: ant.resultado, concluidoEm: ant.concluidoEm });
  return { dia: c.dia, status: 'Liberado', liberadoEm: c.agora, liberadoPor: c.por, os: [...anteriores, ...prontas], resultado: null, concluidoEm: null, historico };
}
