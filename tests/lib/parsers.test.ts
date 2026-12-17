import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { numBR } from '@/lib/tecnicon/numero';
import { parse2304 } from '@/lib/tecnicon/parsers/r2304';
import { parse175, resumo175PorMes } from '@/lib/tecnicon/parsers/r175';
import { parse2620 } from '@/lib/tecnicon/parsers/r2620';
import { RelatorioInvalido } from '@/lib/tecnicon/parsers/erro';

const fx = (n: string) => fs.readFileSync(`tests/fixtures/${n}`, 'utf8');

describe('números pt-BR', () => {
  it('converte', () => {
    expect(numBR('1.018,000')).toBe(1018);
    expect(numBR('-1.234,56')).toBe(-1234.56);
    expect(numBR('0,5')).toBe(0.5);
    expect(() => numBR('abc')).toThrow();
  });
});

describe('2304 Auxílio ao Inventário', () => {
  it('lê itens, referência/descrição pela posição das colunas, e confere com TOTAL GERAL', () => {
    const r = parse2304(fx('2304-local16.txt'));
    expect(r.totalGeral).toBe(6);
    expect(r.itens).toHaveLength(6);
    expect(r.itens[0]).toEqual({ cod: 33, referencia: 'ACE002', descricao: 'PEDRA ABRASIVA GRAO 16', qtd: 9, un: 'UN' });
    expect(r.itens[2]).toEqual({ cod: 85397, referencia: 'F-1234/X', descricao: 'FILTRO DE AR MOTOR KUBOTA', qtd: 1018, un: 'UN' });
    expect(r.itens[3]).toEqual({ cod: 120, referencia: '', descricao: 'GRAXA AZUL', qtd: 2.5, un: 'KG' });
    expect(r.itens[4].qtd).toBe(-1);
  });
  it('divergência com TOTAL GERAL aborta', () => {
    expect(() => parse2304(fx('2304-divergente.txt'))).toThrow(RelatorioInvalido);
    expect(() => parse2304('')).toThrow('TOTAL GERAL não encontrado');
  });
});

describe('175 Resumo NF Saída', () => {
  it('soma por dia e confere com TOTAL GERAL', () => {
    const r = parse175(fx('175.txt'));
    expect(r.dias).toEqual([{ data: '2026-11-03', valor: 12500.5 }, { data: '2026-11-28', valor: 500 }, { data: '2026-12-02', valor: 300000 }]);
    expect(r.totalGeral).toBe(313000.5);
    expect(resumo175PorMes(r.dias)).toEqual([{ mes: '2026-11', faturamento: 13000.5, diasFaturados: 2 }, { mes: '2026-12', faturamento: 300000, diasFaturados: 1 }]);
  });
  it('Σ TOTAL DO DIA ≠ TOTAL GERAL aborta', () => {
    expect(() => parse175(fx('175-divergente.txt'))).toThrow(RelatorioInvalido);
  });
});

describe('2620 Vendas por vendedor/subgrupo', () => {
  it('lê linhas com vendedor, subgrupo, item e mês; devoluções negativas', () => {
    const r = parse2620(fx('2620.txt'));
    expect(r.linhas).toHaveLength(5);
    expect(r.linhas[0]).toEqual({ mes: '2026-11', vendedorCod: 12, vendedor: 'ANA PAULA SOUZA', subgrupoCod: 192, subgrupo: 'PLATAFORMA ELEVATÓRIA TESOURA', codLocacao: 24204, valor: 5300 });
    expect(r.linhas[3]).toMatchObject({ mes: '2026-11', vendedorCod: 20, valor: -5300 });
    expect(r.totalGeral).toBe(12800);
    expect(r.porVendedor).toEqual([
      { mes: '2026-11', vendedorCod: 12, vendedor: 'ANA PAULA SOUZA', valor: 5500 },
      { mes: '2026-12', vendedorCod: 12, vendedor: 'ANA PAULA SOUZA', valor: 10600 },
      { mes: '2026-11', vendedorCod: 20, vendedor: 'BRUNO LIMA', valor: -5300 },
      { mes: '2026-12', vendedorCod: 20, vendedor: 'BRUNO LIMA', valor: 2000 },
    ]);
    expect(r.porSubgrupo).toEqual([
      { mes: '2026-11', subgrupoCod: 192, subgrupo: 'PLATAFORMA ELEVATÓRIA TESOURA', valor: 0 },
      { mes: '2026-12', subgrupoCod: 192, subgrupo: 'PLATAFORMA ELEVATÓRIA TESOURA', valor: 12600 },
      { mes: '2026-11', subgrupoCod: 17, subgrupo: 'FRETES', valor: 200 },
    ]);
  });
  it('subtotal ou total geral que não bate aborta', () => {
    expect(() => parse2620(fx('2620-subtotal-errado.txt'))).toThrow(/sub-grupo 17/);
    expect(() => parse2620(fx('2620-total-errado.txt'))).toThrow(/TOTAL GERAL/);
  });
});
