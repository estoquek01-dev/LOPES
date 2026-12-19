import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { prisma } from '@/server/db';
import { atualizarDashboard } from '../../worker/rotinas/dashboard';
import { MockTecnicon } from '../../worker/tecnicon/mock';
import { baseConsumo, sp } from '../server/helpers';
import { txt2304 } from './fixtures';

describe('rotina Atualizar dashboard', () => {
  let tec: MockTecnicon;
  beforeEach(async () => {
    await baseConsumo();
    tec = new MockTecnicon();
    tec.relatorios.r175 = fs.readFileSync('tests/fixtures/175.txt', 'utf8');
    tec.relatorios.r2620 = fs.readFileSync('tests/fixtures/2620.txt', 'utf8');
    // 23474 = TESOURA ELÉTRICA 12M (cód. locação 24204); 23122 = COMPACTADOR (23573)
    tec.relatorios.r2304['3'] = txt2304([[23474, '', 'TESOURA 12M', 1, 'UN']]);
    tec.relatorios.r2304['14'] = txt2304([[23474, '', 'TESOURA 12M', 2, 'UN'], [23122, '', 'COMPACTADOR', 1, 'UN']]);
    tec.relatorios.r2304['15'] = txt2304([[23474, '', 'TESOURA 12M', 5, 'UN']]);
  });

  it('grava faturamento por mês, vendas e capacidade', async () => {
    const r = await atualizarDashboard(tec, prisma, sp('07:50'));
    expect(tec.chamadas.slice(0, 2)).toEqual(['175:2026-11-01:2026-12-17', '2620:2026-11-01:2026-12-17']);
    const nf = await prisma.nfSaidaMensal.findMany({ orderBy: { mes: 'asc' } });
    expect(nf.map((n) => [n.mes, n.faturamento, n.diasFaturados, n.diasNoMes, n.diasCobertos])).toEqual([
      ['2026-11', 13000.5, 2, 30, 30], ['2026-12', 300000, 1, 31, 17],
    ]);
    expect(await prisma.vendasVendedor.count()).toBe(4);
    const sub = await prisma.vendasSubgrupo.findMany({ where: { subgrupoCod: 17 } });
    expect(sub[0]).toMatchObject({ maquina: false, valor: 200 });
    const t = await prisma.capacidadeItem.findUniqueOrThrow({ where: { codEstoque: 23474 } });
    expect([t.qtdManutencao, t.qtdParaLocacao, t.qtdEmLocacao, t.qtdTotal, t.capacidadeMensal]).toEqual([1, 2, 5, 8, 8 * 5300]);
    expect((await prisma.vendasItem.findMany({ where: { codLocacao: 24204 }, orderBy: { mes: 'asc' } })).map((v) => [v.mes, v.valor])).toEqual([['2026-11', 0], ['2026-12', 10600]]);
    expect(r.resumo).toContain('Top 15 mudou');
    expect(tec.chamadas).toContain('2620:2025-01-01:2026-12-17');
  });

  it('qualquer validação falhando → nada é gravado', async () => {
    tec.relatorios.r2620 = fs.readFileSync('tests/fixtures/2620-total-errado.txt', 'utf8');
    await expect(atualizarDashboard(tec, prisma, sp('07:50'))).rejects.toThrow('Relatório 2620');
    expect(await prisma.nfSaidaMensal.count()).toBe(0);
    expect((await prisma.capacidadeItem.findUniqueOrThrow({ where: { codEstoque: 23474 } })).qtdTotal).toBe(0);
  });

  it('só lê o Tecnicon (nenhuma chamada de escrita)', async () => {
    await atualizarDashboard(tec, prisma, sp('07:50'));
    expect(tec.chamadas.every((c) => /^(175|2620|2304):/.test(c))).toBe(true);
  });
});
