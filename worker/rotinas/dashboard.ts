/* Rotina "Atualizar dashboard" (SPEC §8.4): só lê o Tecnicon; grava tudo de uma vez, só se todas as validações passarem. */
import type { PrismaClient } from '@prisma/client';
import { codigosTop15, ehMaquina, mesesEntre, anterior } from '../../src/lib/dashboard/calc';
import { hojeSP } from '../../src/lib/time';
import { rotuloMes } from '../../src/lib/format';
import { parse175, resumo175PorMes } from '../../src/lib/tecnicon/parsers/r175';
import { parse2620 } from '../../src/lib/tecnicon/parsers/r2620';
import { parse2304 } from '../../src/lib/tecnicon/parsers/r2304';
import type { TecniconAdapter } from '../tecnicon/adapter';

export const INICIO_HISTORICO = '2025-01-01';
const diasDoMes = (mes: string) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();

export async function atualizarDashboard(tec: TecniconAdapter, prisma: PrismaClient, agora: Date = new Date()) {
  const hoje = hojeSP(agora);
  const mesAtual = hoje.slice(0, 7), mesAnt = anterior(mesAtual);
  const ini = `${mesAnt}-01`;
  const meses = [mesAnt, mesAtual];

  // 1. leitura e validação (nada gravado ainda)
  const r175 = parse175(await tec.relatorio175(ini, hoje));
  const porMes = new Map(resumo175PorMes(r175.dias).map((m) => [m.mes, m]));
  const r2620 = parse2620(await tec.relatorio2620(ini, hoje));
  const locais = { 3: new Map<number, number>(), 14: new Map<number, number>(), 15: new Map<number, number>() };
  for (const local of [3, 14, 15] as const) {
    for (const it of parse2304(await tec.relatorio2304(local, true), { local }).itens) locais[local].set(it.cod, (locais[local].get(it.cod) ?? 0) + it.qtd);
  }

  // 2. capacidade e top 15
  const cap = await prisma.capacidadeItem.findMany();
  const topAntes = new Set(codigosTop15(cap.filter((c) => c.capacidadeMensal > 0)));
  const capNova = cap.map((c) => {
    const qtdManutencao = locais[3].get(c.codEstoque) ?? 0, qtdParaLocacao = locais[14].get(c.codEstoque) ?? 0, qtdEmLocacao = locais[15].get(c.codEstoque) ?? 0;
    const qtdTotal = qtdManutencao + qtdParaLocacao + qtdEmLocacao;
    return { ...c, qtdManutencao, qtdParaLocacao, qtdEmLocacao, qtdTotal, capacidadeMensal: Math.round(qtdTotal * c.valorMensal * 100) / 100 };
  });
  const top = codigosTop15(capNova);
  const novosTop = top.filter((c) => !topAntes.has(c));
  let historico: { mes: string; codLocacao: number; valor: number }[] = [];
  if (novosTop.length) {
    const h = parse2620(await tec.relatorio2620(INICIO_HISTORICO, hoje));
    historico = h.porItem.filter((x) => novosTop.includes(x.codLocacao));
  }

  // 3. gravação em uma transação
  const itensMeses = meses.flatMap((mes) => top.map((cod) => ({
    mes, codLocacao: cod, valor: Math.round(r2620.porItem.filter((x) => x.mes === mes && x.codLocacao === cod).reduce((s, x) => s + x.valor, 0) * 100) / 100,
  })));
  await prisma.$transaction([
    ...meses.map((mes) => {
      const m = porMes.get(mes);
      const dados = {
        faturamento: m?.faturamento ?? 0, diasFaturados: m?.diasFaturados ?? 0, diasNoMes: diasDoMes(mes),
        diasCobertos: mes === mesAtual ? Number(hoje.slice(8, 10)) : diasDoMes(mes), extraidoEm: agora,
      };
      return prisma.nfSaidaMensal.upsert({ where: { mes }, create: { mes, ...dados }, update: dados });
    }),
    prisma.vendasVendedor.deleteMany({ where: { mes: { in: meses } } }),
    prisma.vendasVendedor.createMany({ data: r2620.porVendedor.filter((v) => meses.includes(v.mes)) }),
    prisma.vendasSubgrupo.deleteMany({ where: { mes: { in: meses } } }),
    prisma.vendasSubgrupo.createMany({ data: r2620.porSubgrupo.filter((v) => meses.includes(v.mes)).map((v) => ({ ...v, maquina: ehMaquina(v.subgrupoCod) })) }),
    prisma.vendasItem.deleteMany({ where: { OR: [{ mes: { in: meses } }, { codLocacao: { in: novosTop } }] } }),
    prisma.vendasItem.createMany({ data: [...historico.filter((h) => !meses.includes(h.mes)), ...itensMeses] }),
    ...capNova.map((c) => prisma.capacidadeItem.update({
      where: { codEstoque: c.codEstoque },
      data: { qtdManutencao: c.qtdManutencao, qtdParaLocacao: c.qtdParaLocacao, qtdEmLocacao: c.qtdEmLocacao, qtdTotal: c.qtdTotal, capacidadeMensal: c.capacidadeMensal },
    })),
  ]);
  const fat = meses.map((m) => porMes.get(m)?.faturamento ?? 0);
  return {
    resumo: `Faturamento ${mesesEntre(mesAnt, mesAtual).map(rotuloMes).join(' e ')} atualizado (R$ ${fat.map((v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })).join(' / ')}).${novosTop.length ? ` Top 15 mudou: ${novosTop.join(', ')} reprocessado(s) desde 01/2025.` : ''}`,
    detalhes: { total175: r175.totalGeral, total2620: r2620.totalGeral, novosTop },
  };
}
