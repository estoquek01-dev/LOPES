import { describe, it, expect } from 'vitest';
import {
  mesesEntre, normalizarPeriodo, atalho, metaPeriodo, faturamentoVendedor, faturamentoSubgrupo,
  taxaSubgrupo, ocupacaoGeral, top15Itens, mesParcial, ehMaquina,
} from '@/lib/dashboard/calc';

const nf = [
  { mes: '2026-10', faturamento: 600000, diasNoMes: 31, diasCobertos: 31 },
  { mes: '2026-11', faturamento: 700000, diasNoMes: 30, diasCobertos: 30 },
  { mes: '2026-12', faturamento: 316550.55, diasNoMes: 31, diasCobertos: 17 },
];

describe('período', () => {
  it('lista de meses e inversão', () => {
    expect(mesesEntre('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(normalizarPeriodo('2026-12', '2026-10')).toEqual({ ini: '2026-10', fim: '2026-12' });
  });
  it('atalhos', () => {
    const l = ['2025-01', '2025-12', '2026-01', '2026-12'];
    expect(atalho('atual', l)).toEqual(['2026-12', '2026-12']);
    expect(atalho('anterior', l)).toEqual(['2026-11', '2026-11']);
    expect(atalho('ano', l)).toEqual(['2026-01', '2026-12']);
    expect(atalho('anoant', l)).toEqual(['2025-01', '2025-12']);
    expect(atalho('tudo', l)).toEqual(['2025-01', '2026-12']);
    expect(atalho('atual', [])).toBeNull();
    expect(atalho('anterior', ['2026-01'])).toEqual(['2025-12', '2025-12']);
  });
  it('mês incompleto no período', () => {
    expect(mesParcial(nf, '2026-10', '2026-12')).toEqual({ mes: '2026-12', diasCobertos: 17 });
    expect(mesParcial(nf, '2026-10', '2026-11')).toBeNull();
  });
});

describe('meta', () => {
  it('1 mês: meta 650.000; percentual com 1 casa; falta', () => {
    expect(metaPeriodo(nf, '2026-12', '2026-12')).toEqual({ faturado: 316550.55, meta: 650000, falta: 333449.45, percentual: 48.7, meses: 1 });
  });
  it('vários meses: meta × meses; falta nunca negativa', () => {
    expect(metaPeriodo(nf, '2026-10', '2026-11')).toEqual({ faturado: 1300000, meta: 1300000, falta: 0, percentual: 100, meses: 2 });
    expect(metaPeriodo(nf, '2026-11', '2026-11')).toMatchObject({ falta: 0, percentual: 107.7 });
    expect(metaPeriodo(nf, '2026-12', '2026-10').meses).toBe(3);
    expect(metaPeriodo(nf, '2026-12', '2026-10').meta).toBe(1950000);
  });
});

describe('vendedores e subgrupos', () => {
  const vv = [
    { mes: '2026-12', vendedorCod: 1, vendedor: 'ANA', valor: 100 },
    { mes: '2026-12', vendedorCod: 2, vendedor: 'BIA', valor: 300 },
    { mes: '2026-11', vendedorCod: 1, vendedor: 'ANA', valor: 500 },
    { mes: '2026-12', vendedorCod: 3, vendedor: 'CAU', valor: 50 },
    { mes: '2026-12', vendedorCod: 3, vendedor: 'CAU', valor: -50 },
  ];
  it('soma por vendedor no período, remove zeros e ordena desc', () => {
    expect(faturamentoVendedor(vv, '2026-12', '2026-12')).toEqual([{ vendedor: 'BIA', valor: 300 }, { vendedor: 'ANA', valor: 100 }]);
    expect(faturamentoVendedor(vv, '2026-11', '2026-12')[0]).toEqual({ vendedor: 'ANA', valor: 600 });
  });
  it('subgrupos não-máquina somados em OUTROS (no fim)', () => {
    expect(ehMaquina(17)).toBe(false);
    expect(ehMaquina(192)).toBe(true);
    const vs = [
      { mes: '2026-12', subgrupoCod: 192, subgrupo: 'TESOURA', maquina: true, valor: 1000 },
      { mes: '2026-12', subgrupoCod: 284, subgrupo: 'COMPACTAÇÃO', maquina: true, valor: 2000 },
      { mes: '2026-12', subgrupoCod: 17, subgrupo: 'FRETE', maquina: false, valor: 5000 },
      { mes: '2026-12', subgrupoCod: 24, subgrupo: 'PEÇAS', maquina: false, valor: 10 },
    ];
    expect(faturamentoSubgrupo(vs, '2026-12', '2026-12')).toEqual([
      { subgrupo: 'COMPACTAÇÃO', valor: 2000, maquina: true },
      { subgrupo: 'TESOURA', valor: 1000, maquina: true },
      { subgrupo: 'OUTROS', valor: 5010, maquina: false },
    ]);
  });
});

describe('taxas', () => {
  const cap = [
    { codEstoque: 1, codLocacao: 10, item: 'TESOURA 8M', subgrupoCod: 192, subgrupo: 'TESOURA', qtdTotal: 2, capacidadeMensal: 10000 },
    { codEstoque: 2, codLocacao: 20, item: 'TESOURA 12M', subgrupoCod: 192, subgrupo: 'TESOURA', qtdTotal: 1, capacidadeMensal: 5000 },
    { codEstoque: 3, codLocacao: 30, item: 'BALANCIM', subgrupoCod: 246, subgrupo: 'BALANCIM', qtdTotal: 9, capacidadeMensal: 99999 },
    { codEstoque: 4, codLocacao: null, item: 'CONTAINER', subgrupoCod: 130, subgrupo: 'CONTAINER', qtdTotal: 1, capacidadeMensal: 2500 },
  ];
  const vs = [
    { mes: '2026-12', subgrupoCod: 192, subgrupo: 'TESOURA PTA', maquina: true, valor: 7500 },
    { mes: '2026-11', subgrupoCod: 192, subgrupo: 'TESOURA PTA', maquina: true, valor: 15000 },
    { mes: '2026-12', subgrupoCod: 246, subgrupo: 'BALANCIM', maquina: true, valor: 1 },
  ];
  it('capacidade × meses, Balancim (246) fora, junta por código do subgrupo', () => {
    expect(taxaSubgrupo(vs, cap, '2026-12', '2026-12')).toEqual([
      { subgrupo: 'TESOURA', faturado: 7500, capacidade: 15000, taxa: 50 },
      { subgrupo: 'CONTAINER', faturado: 0, capacidade: 2500, taxa: 0 },
    ]);
    expect(taxaSubgrupo(vs, cap, '2026-11', '2026-12')[0]).toEqual({ subgrupo: 'TESOURA', faturado: 22500, capacidade: 30000, taxa: 75 });
  });
  it('taxa geral das máquinas', () => {
    expect(ocupacaoGeral(taxaSubgrupo(vs, cap, '2026-12', '2026-12'))).toEqual({ faturado: 7500, capacidade: 17500, taxa: 42.9 });
    expect(ocupacaoGeral([])).toEqual({ faturado: 0, capacidade: 0, taxa: 0 });
  });
  it('top 15 por capacidade mensal (só itens com código de locação)', () => {
    const vi = [{ mes: '2026-12', codLocacao: 10, valor: 2500 }, { mes: '2026-12', codLocacao: 20, valor: 5000 }];
    const t = top15Itens(cap, vi, '2026-12', '2026-12');
    expect(t.map((r) => r.item)).toEqual(['BALANCIM', 'TESOURA 8M', 'TESOURA 12M']);
    expect(t[1]).toEqual({ item: 'TESOURA 8M', quantidade: 2, capacidade: 10000, faturado: 2500, taxa: 25 });
    const muitos = Array.from({ length: 20 }, (_, i) => ({ ...cap[0], codEstoque: 100 + i, codLocacao: 100 + i, capacidadeMensal: i }));
    expect(top15Itens(muitos, [], '2026-12', '2026-12')).toHaveLength(15);
  });
});
