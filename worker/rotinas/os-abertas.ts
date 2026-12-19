import type { PrismaClient } from '@prisma/client';
import type { ProdutoOS, TecniconAdapter } from '../tecnicon/adapter';

/** Regrava o espelho das OS abertas (Status contém A) com os itens completos e o valor (Ver Custos). */
export async function regravarOsAbertas(tec: TecniconAdapter, prisma: PrismaClient, agora: Date) {
  const abertas = await tec.osAbertas();
  const avisos: string[] = [];
  const comItens: { o: (typeof abertas)[number]; itens: ProdutoOS[] }[] = [];
  for (const o of abertas) {
    try {
      comItens.push({ o, itens: await tec.produtosDaOS(o.numero) });
    } catch {
      comItens.push({ o, itens: [] });
      avisos.push(`Não foi possível ler os itens da OS ${o.numero}.`);
    }
  }
  await prisma.$transaction([
    prisma.osItem.deleteMany(),
    prisma.osAberta.deleteMany(),
    ...comItens.map(({ o, itens }) => prisma.osAberta.create({
      data: {
        numero: o.numero, cmaq: o.cmaq, maquina: o.maquina, data: o.data, hora: o.hora, tarefa: o.tarefa, gravidade: o.gravidade,
        obs: o.obs, funcionario: o.funcionario, valor: Math.round(itens.reduce((s, i) => s + i.valorTotal, 0) * 100) / 100, atualizadoEm: agora,
        itens: { create: itens.map((i, ordem) => ({ ordem: ordem + 1, codigo: i.codigo, produto: i.produto, qtd: i.qtd, func: i.func, funcCod: i.funcCod, valorUnit: i.valorUnit, valorTotal: i.valorTotal })) },
      },
    })),
    prisma.estadoSync.upsert({ where: { id: 'estado' }, create: { id: 'estado', osAtualizadoEm: agora }, update: { osAtualizadoEm: agora } }),
  ]);
  return { total: abertas.length, avisos };
}
