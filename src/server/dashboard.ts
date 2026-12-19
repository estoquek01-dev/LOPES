import type { Usuario } from '@prisma/client';
import { prisma } from './db';
import { exigirPerfil } from './perm';
import { hojeSP } from '@/lib/time';
import {
  faturamentoSubgrupo, faturamentoVendedor, mesParcial, metaPeriodo, normalizarPeriodo, ocupacaoGeral, taxaSubgrupo, top15Itens,
} from '@/lib/dashboard/calc';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function dadosDashboard(u: Usuario, q: { ini?: string | null; fim?: string | null }, agora: Date = new Date()) {
  exigirPerfil(u, 'comercial', 'admin');
  const [nf, vv, vs, vi, cap] = await Promise.all([
    prisma.nfSaidaMensal.findMany({ orderBy: { mes: 'asc' } }),
    prisma.vendasVendedor.findMany(),
    prisma.vendasSubgrupo.findMany(),
    prisma.vendasItem.findMany(),
    prisma.capacidadeItem.findMany(),
  ]);
  const meses = nf.map((r) => r.mes);
  const mesAtual = hojeSP(agora).slice(0, 7);
  const padrao = meses.includes(mesAtual) ? mesAtual : meses[meses.length - 1] ?? mesAtual;
  const ini0 = q.ini && MES.test(q.ini) ? q.ini : null;
  const fim0 = q.fim && MES.test(q.fim) ? q.fim : null;
  const { ini, fim } = normalizarPeriodo(ini0 ?? fim0 ?? padrao, fim0 ?? ini0 ?? padrao);
  const taxas = taxaSubgrupo(vs, cap, ini, fim);
  const atualizadoEm = nf.reduce<Date | null>((m, r) => (!m || r.extraidoEm > m ? r.extraidoEm : m), null);
  return {
    meses, periodo: { ini, fim },
    atualizadoEm: atualizadoEm?.toISOString() ?? null,
    parcial: mesParcial(nf, ini, fim),
    meta: metaPeriodo(nf, ini, fim),
    vendedores: faturamentoVendedor(vv, ini, fim),
    subgrupos: faturamentoSubgrupo(vs, ini, fim),
    taxas,
    ocupacao: ocupacaoGeral(taxas),
    top15: top15Itens(cap, vi, ini, fim),
  };
}
export type DadosDashboard = Awaited<ReturnType<typeof dadosDashboard>>;
