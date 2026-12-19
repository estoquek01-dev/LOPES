/* Rotina "Verificar estoque de peças" (SPEC §8.1): só lê o Tecnicon. */
import type { PrismaClient } from '@prisma/client';
import { parse2304 } from '../../src/lib/tecnicon/parsers/r2304';
import { ErroTecnicon, LOCAL_PECAS, type TecniconAdapter } from '../tecnicon/adapter';

const ate5 = (l: number[]) => l.slice(0, 5).join(', ') + (l.length > 5 ? ` e mais ${l.length - 5}` : '');

export async function verificarEstoque(tec: TecniconAdapter, prisma: PrismaClient, agora: Date = new Date()) {
  const { itens: todos } = parse2304(await tec.relatorio2304(LOCAL_PECAS, false), { local: LOCAL_PECAS });
  // o relatório pode trazer linhas com saldo 0 (parâmetro Estoque); a tela só lista peças com saldo
  const itens = todos.filter((i) => i.qtd > 0);
  if (!itens.length) throw new ErroTecnicon('Relatório 2304 sem peças com saldo; nada foi alterado');
  const antes = new Set((await prisma.peca.findMany({ select: { cod: true } })).map((p) => p.cod));
  const novos = new Set(itens.map((i) => i.cod));
  const entraram = itens.map((i) => i.cod).filter((c) => !antes.has(c));
  const sairam = [...antes].filter((c) => !novos.has(c)).sort((a, b) => a - b);
  // parâmetro errado/tela mudada não pode apagar o cadastro: recusa se sairiam mais de 50% das peças (cadastro ≥ 20)
  if (antes.size >= 20 && sairam.length > antes.size / 2) {
    throw new ErroTecnicon(`Relatório 2304 removeria ${sairam.length} de ${antes.size} peças; conferir o relatório no Tecnicon`);
  }
  await prisma.$transaction([
    prisma.peca.deleteMany({ where: { cod: { in: sairam } } }),
    ...itens.map((i) => prisma.peca.upsert({
      where: { cod: i.cod },
      create: { cod: i.cod, referencia: i.referencia, descricao: i.descricao, saldo: i.qtd, unidade: i.un, atualizadoEm: agora },
      update: { referencia: i.referencia, descricao: i.descricao, saldo: i.qtd, unidade: i.un, atualizadoEm: agora },
    })),
    prisma.estadoSync.upsert({ where: { id: 'estado' }, create: { id: 'estado', saldosAtualizadoEm: agora }, update: { saldosAtualizadoEm: agora } }),
  ]);
  const comSaldo = itens.length;
  return {
    resumo: `${comSaldo} peças com saldo.${entraram.length ? ` Entraram: ${ate5(entraram)}.` : ''}${sairam.length ? ` Saíram: ${ate5(sairam)}.` : ''}`,
    detalhes: { itens: todos.length, entraram, sairam },
  };
}
