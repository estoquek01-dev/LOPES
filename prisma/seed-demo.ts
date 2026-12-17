/* Dados FICTÍCIOS para ver o dashboard em desenvolvimento. Nunca rode em produção:
   os dados reais vêm da rotina "Atualizar dashboard" (relatórios 175, 2620 e 2304). */
import { PrismaClient } from '@prisma/client';
import { codigosTop15, ehMaquina, mesesEntre } from '../src/lib/dashboard/calc';
import { hojeSP } from '../src/lib/time';

if (process.env.NODE_ENV === 'production') throw new Error('seed-demo não roda em produção.');
const prisma = new PrismaClient();
let s = 42;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

const hoje = hojeSP();
const meses = mesesEntre('2025-01', hoje.slice(0, 7));
const cap = await prisma.capacidadeItem.findMany();
for (const c of cap) {
  const qm = Math.floor(rnd() * 2), qp = Math.floor(rnd() * 4), ql = Math.floor(rnd() * 8);
  await prisma.capacidadeItem.update({ where: { codEstoque: c.codEstoque }, data: { qtdManutencao: qm, qtdParaLocacao: qp, qtdEmLocacao: ql, qtdTotal: qm + qp + ql, capacidadeMensal: (qm + qp + ql) * c.valorMensal } });
}
const capAtual = await prisma.capacidadeItem.findMany();
const subgrupos = [...new Map(capAtual.map((c) => [c.subgrupoCod, c.subgrupo])).entries()];
const outros: [number, string][] = [[17, 'FRETES (DEMO)'], [24, 'PEÇAS E SERVIÇOS (DEMO)']];
const vendedores = ['VENDEDOR DEMO A', 'VENDEDOR DEMO B', 'VENDEDOR DEMO C', 'VENDEDOR DEMO D', 'VENDEDOR DEMO E'];
const top = codigosTop15(capAtual);

await prisma.$transaction([prisma.nfSaidaMensal.deleteMany(), prisma.vendasVendedor.deleteMany(), prisma.vendasSubgrupo.deleteMany(), prisma.vendasItem.deleteMany()]);
for (const mes of meses) {
  const total = Math.round((480000 + rnd() * 300000) * 100) / 100;
  const dias = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0).getDate();
  const cobertos = mes === hoje.slice(0, 7) ? Number(hoje.slice(8)) : dias;
  const fat = Math.round(total * (cobertos / dias) * 100) / 100;
  await prisma.nfSaidaMensal.create({ data: { mes, faturamento: fat, diasFaturados: Math.round(cobertos * 0.7), diasNoMes: dias, diasCobertos: cobertos, extraidoEm: new Date() } });
  const pesos = vendedores.map(() => rnd());
  const sp = pesos.reduce((a, b) => a + b, 0);
  await prisma.vendasVendedor.createMany({ data: vendedores.map((v, i) => ({ mes, vendedorCod: i + 1, vendedor: v, valor: Math.round((fat * pesos[i]) / sp * 100) / 100 })) });
  const todos = [...subgrupos, ...outros];
  const ps = todos.map(() => rnd());
  const sps = ps.reduce((a, b) => a + b, 0);
  await prisma.vendasSubgrupo.createMany({ data: todos.map(([cod, nome], i) => ({ mes, subgrupoCod: cod, subgrupo: nome, maquina: ehMaquina(cod), valor: Math.round((fat * ps[i]) / sps * 100) / 100 })) });
  await prisma.vendasItem.createMany({ data: top.map((cod) => ({ mes, codLocacao: cod, valor: Math.round(rnd() * 40000 * 100) / 100 })) });
}
console.log(`Dados fictícios do dashboard gravados: ${meses.length} meses.`);
await prisma.$disconnect();
