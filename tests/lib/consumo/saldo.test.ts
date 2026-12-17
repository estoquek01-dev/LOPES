import { describe, it, expect } from 'vitest';
import { detalheDisponivel, disponivel } from '@/lib/consumo/saldo';
import { os, ped } from './fixtures';

describe('saldo disponível', () => {
  const ctx = {
    saldos: { 85397: 10 } as Record<number, number>,
    osAbertas: [os(1, 100, [[85397, 2], [11, 5]]), os(2, 200, [[85397, 1.5]])],
    pedidos: [
      ped({ codigo: 85397, qtd: 1, status: 'Aguardando' }),
      ped({ codigo: 85397, qtd: 0.5, status: 'Processando' }),
      ped({ codigo: 85397, qtd: 3, status: 'Lançado' }),
      ped({ codigo: 85397, qtd: 4, status: 'Removido' }),
      ped({ codigo: 85397, qtd: 4, status: 'Aguardando', tipo: 'alteracao' }),
    ],
    carrinho: [{ codigo: 85397, qtd: 2 }],
  };

  it('desconta OS abertas, pedidos Aguardando/Processando e carrinho', () => {
    expect(detalheDisponivel(ctx, 85397)).toEqual({ base: 10, emOS: 3.5, reservado: 3.5, disponivel: 3 });
    expect(disponivel(ctx, 85397)).toBe(3);
  });

  it('peça sem saldo registrado tem base 0', () => {
    expect(disponivel(ctx, 999)).toBe(0);
  });

  it('arredonda a 3 casas', () => {
    expect(disponivel({ ...ctx, saldos: { 5: 0.3 }, osAbertas: [os(3, 1, [[5, 0.1]])], pedidos: [], carrinho: [{ codigo: 5, qtd: 0.1 }] }, 5)).toBe(0.1);
  });
});
