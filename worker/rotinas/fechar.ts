/* Rotina "Fechar OS conferidas" (SPEC §8.3). Só fecha OS liberada e com Produtos = itens confirmados. */
import { Prisma, type PrismaClient } from '@prisma/client';
import { hojeSP } from '../../src/lib/time';
import type { FechamentoOs } from '../../src/lib/consumo/tipos';
import type { ProdutoOS, TecniconAdapter } from '../tecnicon/adapter';

/** Compara linha a linha; devolve o motivo da divergência ou null. */
export function divergencia(tecnicon: ProdutoOS[], confirmados: FechamentoOs['itens']): string | null {
  const n = Math.max(tecnicon.length, confirmados.length);
  for (let i = 0; i < n; i++) {
    const t = tecnicon[i], c = confirmados[i];
    if (t && !c) return `produto ${t.codigo} no Tecnicon não foi confirmado`;
    if (c && !t) return `produto ${c.codigo} confirmado não está no Tecnicon`;
    if (t.codigo !== c.codigo) return `produto ${t.codigo} no Tecnicon não foi confirmado`;
    if (Math.abs(t.qtd - c.qtd) > 1e-9) return `produto ${t.codigo}: Tecnicon tem ${t.qtd}, confirmado ${c.qtd}`;
  }
  return null;
}

export async function fecharConferidas(tec: TecniconAdapter, prisma: PrismaClient, agora: Date = new Date()) {
  const dia = hojeSP(agora);
  const f = await prisma.fechamento.findUnique({ where: { dia } });
  if (!f || f.status !== 'Liberado') return { resumo: 'Nada liberado para fechamento', detalhes: {} };
  const lista = (f.os as unknown as FechamentoOs[]) ?? [];
  const pend = await prisma.pedido.findMany({ where: { status: { in: ['Aguardando', 'Processando'] } } });
  const abertas = new Set((await tec.osAbertas()).map((o) => o.numero));
  const resultado: Record<string, { fechada: boolean; motivo?: string }> = {};

  for (const o of lista) {
    const pendente = pend.some((p) => (p.tipo === 'consumo' && p.destino === 'maquina' && (p.osRef === o.numero || p.osNumero === o.numero))
      || (p.tipo === 'alteracao' && p.osNumero === o.numero)
      || (p.tipo === 'consumo' && p.destino === 'maquina' && !p.osRef && !p.osNumero && p.maquinaCod === o.cmaq));
    if (pendente) { resultado[o.numero] = { fechada: false, motivo: 'item ainda não lançado' }; continue; }
    if (!abertas.has(o.numero)) { resultado[o.numero] = { fechada: false, motivo: 'OS não está aberta no Tecnicon' }; continue; }
    try {
      const produtos = await tec.produtosDaOS(o.numero);
      const motivo = divergencia(produtos, o.itens);
      if (motivo) { resultado[o.numero] = { fechada: false, motivo }; continue; }
      const ultima = [...produtos].reverse().find((p) => p.qtd > 0);
      let funcCod = ultima?.funcCod ?? null;
      if (funcCod == null) {
        const ped = await prisma.pedido.findFirst({ where: { tipo: 'consumo', status: 'Lançado', osNumero: o.numero, qtd: { gt: 0 } }, orderBy: { processadoEm: 'desc' } });
        funcCod = ped?.funcCod ?? null;
      }
      if (funcCod == null) { resultado[o.numero] = { fechada: false, motivo: 'funcionário da última peça não identificado' }; continue; }
      await tec.fecharOS(o.numero, funcCod);
      resultado[o.numero] = { fechada: true };
    } catch (e) {
      resultado[o.numero] = { fechada: false, motivo: (e instanceof Error ? e.message : String(e)).slice(0, 160) };
    }
  }

  const fechadas = Object.keys(resultado).filter((k) => resultado[k].fechada).map(Number);
  await prisma.$transaction([
    prisma.fechamento.update({ where: { dia }, data: { status: 'Concluído', concluidoEm: agora, resultado: resultado as Prisma.InputJsonValue } }),
    prisma.osItem.deleteMany({ where: { osNumero: { in: fechadas } } }),
    prisma.osAberta.deleteMany({ where: { numero: { in: fechadas } } }),
  ]);
  const nao = Object.keys(resultado).filter((k) => !resultado[k].fechada);
  return {
    resumo: `${fechadas.length} OS fechada(s)${fechadas.length ? ': ' + fechadas.join(', ') : ''}.${nao.length ? ` Não fechadas: ${nao.map((k) => `${k} (${resultado[k].motivo})`).join(', ')}.` : ''}`,
    detalhes: resultado,
  };
}
