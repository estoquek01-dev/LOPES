import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { verificarEstoque } from '../../worker/rotinas/estoque';
import { MockTecnicon } from '../../worker/tecnicon/mock';
import { baseConsumo, sp } from '../server/helpers';
import { txt2304 } from './fixtures';

describe('rotina Verificar estoque de peças', () => {
  let tec: MockTecnicon;
  beforeEach(async () => { await baseConsumo(); tec = new MockTecnicon(); });

  it('lista = exatamente o relatório; peça que sumiu sai; nova entra; saldo sem desconto de OS', async () => {
    tec.relatorios.r2304['16'] = txt2304([[85397, 'R1', 'FILTRO   DE AR', 7, 'UN'], [11, '', 'GRAXA', 4.5, 'KG'], [500, 'N1', 'PECA NOVA', 3, 'UN']]);
    const r = await verificarEstoque(tec, prisma, sp('06:30'));
    const pecas = await prisma.peca.findMany({ orderBy: { cod: 'asc' } });
    expect(pecas.map((p) => [p.cod, p.descricao, p.saldo])).toEqual([[11, 'GRAXA', 4.5], [500, 'PECA NOVA', 3], [85397, 'FILTRO DE AR', 7]]);
    expect((await prisma.estadoSync.findUniqueOrThrow({ where: { id: 'estado' } })).saldosAtualizadoEm).toEqual(sp('06:30'));
    expect(r.resumo).toBe('3 peças com saldo. Entraram: 500. Saíram: 22.');
    expect(tec.chamadas).toEqual(['2304:16:false']);
  });

  it('relatório divergente não grava nada', async () => {
    tec.relatorios.r2304['16'] = txt2304([[85397, 'R1', 'FILTRO', 7, 'UN']], 2);
    await expect(verificarEstoque(tec, prisma, sp('06:30'))).rejects.toThrow('Relatório 2304');
    expect(await prisma.peca.count()).toBe(3);
  });

  it('só grava peças com saldo positivo; peça que zerou sai; itens = linhas do relatório', async () => {
    tec.relatorios.r2304['16'] = txt2304([[85397, 'R1', 'FILTRO', 7, 'UN'], [11, '', 'GRAXA', 0, 'KG'], [500, 'N1', 'SEM SALDO', 0, 'UN'], [600, 'N2', 'COM SALDO', 2, 'UN']]);
    const r = await verificarEstoque(tec, prisma, sp('06:30'));
    const pecas = await prisma.peca.findMany({ orderBy: { cod: 'asc' } });
    expect(pecas.map((p) => [p.cod, p.saldo])).toEqual([[600, 2], [85397, 7]]);
    expect(r.detalhes.itens).toBe(4);
    expect(r.detalhes.entraram).toEqual([600]);
    expect(r.detalhes.sairam).toContain(11);
    expect(r.resumo).toMatch(/^2 peças com saldo\./);
  });

  async function cadastro(n: number) {
    await prisma.peca.deleteMany();
    await prisma.peca.createMany({ data: Array.from({ length: n }, (_, i) => ({ cod: 1000 + i, referencia: '', descricao: `PECA ${i}`, saldo: 1, unidade: 'UN', atualizadoEm: sp('06:00') })) });
  }

  it('relatório sem nenhuma peça com saldo → recusa e não altera o cadastro', async () => {
    await cadastro(100);
    tec.relatorios.r2304['16'] = txt2304([[1000, 'R', 'ZERADA', 0, 'UN']]);
    await expect(verificarEstoque(tec, prisma, sp('06:30'))).rejects.toThrow('Relatório 2304 sem peças com saldo; nada foi alterado');
    expect(await prisma.peca.count()).toBe(100);
  });

  it('relatório que removeria mais de 50% do cadastro (≥ 20 peças) → recusa e não altera', async () => {
    await cadastro(100);
    tec.relatorios.r2304['16'] = txt2304(Array.from({ length: 40 }, (_, i) => [1000 + i, 'R', `PECA ${i}`, 2, 'UN'] as [number, string, string, number, string]));
    await expect(verificarEstoque(tec, prisma, sp('06:30'))).rejects.toThrow('removeria 60 de 100 peças; conferir o relatório no Tecnicon');
    expect(await prisma.peca.count()).toBe(100);
    expect((await prisma.peca.findUniqueOrThrow({ where: { cod: 1000 } })).saldo).toBe(1);
  });

  it('exatamente 50% de saída passa; cadastro pequeno (< 20) não tem o limite', async () => {
    await cadastro(100);
    tec.relatorios.r2304['16'] = txt2304(Array.from({ length: 50 }, (_, i) => [1000 + i, 'R', `PECA ${i}`, 2, 'UN'] as [number, string, string, number, string]));
    await verificarEstoque(tec, prisma, sp('06:30'));
    expect(await prisma.peca.count()).toBe(50);
    await cadastro(10);
    tec.relatorios.r2304['16'] = txt2304([[1000, 'R', 'PECA 0', 2, 'UN']]);
    await verificarEstoque(tec, prisma, sp('06:30'));
    expect(await prisma.peca.count()).toBe(1);
  });

  it('primeira carga (cadastro vazio) não tem limite', async () => {
    await prisma.peca.deleteMany();
    tec.relatorios.r2304['16'] = txt2304([[1, 'R', 'A', 2, 'UN']]);
    await verificarEstoque(tec, prisma, sp('06:30'));
    expect(await prisma.peca.count()).toBe(1);
  });
});
