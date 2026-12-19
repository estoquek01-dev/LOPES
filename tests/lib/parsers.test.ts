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
  describe('formato real', () => {
    const txt = fx('2304-formato-real.txt');
    it('lê referência/descrição mesmo desalinhadas, item sem referência e cabeçalho repetido; detecta o local', () => {
      const r = parse2304(txt, { local: 3 });
      expect(r.local).toBe(3);
      expect(r.totalGeral).toBe(8);
      expect(r.itens.map((i) => [i.cod, i.referencia, i.descricao, i.qtd, i.un])).toEqual([
        [98001, 'FIXT001', 'PECA FICTICIA A', 0, 'UN'],
        [98002, 'FIXT002', 'ITEM FICTICIO B', 5, 'UN'],
        [98003, '', 'PECA FICTICIA SEM REFERENCIA', 2.5, 'KG'],
        [98004, 'FIXT003', 'KIT FICTICIO C', 12, 'UN'],
        [98005, 'FIXT004', 'ITEM FICTICIO COM ESPACOS', -1, 'PC'],
        [98006, '', 'TUBO FICTICIO LONGO SEM REFERENCIA', 3, 'UN'],
        [98007, 'FIXT-REFERENCIA-LONGA-00001', 'PECA FICTICIA D', 4, 'UN'],
        [98008, 'FIXT005', 'PECA FICTICIA E', 0, 'UN'],
      ]);
    });
    it('local diferente do pedido aborta', () => {
      expect(() => parse2304(txt, { local: 16 })).toThrow(new RelatorioInvalido('2304', 'local 3 no relatório, esperado 16'));
      expect(() => parse2304(txt, { local: 16 })).toThrow('Relatório 2304: local 3 no relatório, esperado 16');
    });
    it('faixa de locais aborta', () => {
      expect(() => parse2304(txt.replace('LOCAL ESTOQUE: 3 A 3', 'LOCAL ESTOQUE: 3 A 5'))).toThrow('faixa de locais');
    });
    it('formato antigo (LOCAL: 16) confere; sem linha de local não dá para conferir', () => {
      expect(parse2304(fx('2304-local16.txt'), { local: 16 }).local).toBe(16);
      expect(() => parse2304(fx('2304-local16.txt'), { local: 3 })).toThrow(RelatorioInvalido);
      const semLocal = txt.split('\n').filter((l) => !l.includes('LOCAL ESTOQUE')).join('\n');
      const r = parse2304(semLocal, { local: 16 });
      expect(r.local).toBeNull();
      expect(r.itens).toHaveLength(8);
    });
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
  it('formato real: cabeçalho por página, devolução sem V/P e dia só com devolução', () => {
    const r = parse175(fx('175-formato-real.txt'));
    expect(r.dias).toEqual([{ data: '2026-12-01', valor: 3800.5 }, { data: '2026-12-02', valor: 700 }, { data: '2026-12-03', valor: -1500 }]);
    expect(r.totalGeral).toBe(3000.5);
  });
  it('Σ TOTAL DO DIA ≠ TOTAL GERAL aborta', () => {
    expect(() => parse175(fx('175-divergente.txt'))).toThrow(RelatorioInvalido);
  });
});

describe('2620 Vendas por vendedor/subgrupo', () => {
  it('formato real: MARCA, FAMILIA, vendedor repetido sob outra marca, linha só com quantidade, TOTAL GERAL sem dois-pontos', () => {
    const r = parse2620(fx('2620-formato-real.txt'));
    expect(r.linhas).toHaveLength(5);
    expect(r.totalGeral).toBe(2100);
    expect(r.porVendedor).toEqual([
      { mes: '2026-12', vendedorCod: 901, vendedor: 'VENDEDOR EXEMPLO UM', valor: 980 },
      { mes: '2026-12', vendedorCod: 902, vendedor: 'VENDEDOR EXEMPLO DOIS', valor: 1120 },
    ]);
    expect(r.porSubgrupo.map((x) => [x.subgrupoCod, x.valor])).toEqual([[11, 980], [12, 1120]]);
    expect(r.linhas[2]).toMatchObject({ codLocacao: 66102, valor: -70 });
  });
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
