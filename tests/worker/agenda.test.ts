import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { AGENDA } from '../../worker/agenda';
import { executarRotina } from '../../worker/execucao';
import { resetDb } from '../setup-db';

describe('agenda', () => {
  it('horários do §8, segunda a sexta, em São Paulo', () => {
    expect(Object.fromEntries(AGENDA.map((a) => [a.rotina, a.cron]))).toEqual({
      estoque: '30 6,11,14,17 * * 1-5',
      lancar: '0 7,12,15,18 * * 1-5',
      fechar: '47 18,19,20,21 * * 1-5',
      dashboard: '50 7,11,17 * * 1-5',
    });
  });
});

describe('execução de rotina', () => {
  beforeEach(resetDb);

  it('grava log com status e resumo; erro vira status Erro sem derrubar o worker', async () => {
    await executarRotina(prisma, 'estoque', async () => ({ resumo: 'ok!', detalhes: { a: 1 } }));
    await executarRotina(prisma, 'lancar', async () => { throw new Error('Sessão Expirada'); });
    const ex = await prisma.execucaoRotina.findMany({ orderBy: { id: 'asc' } });
    expect(ex.map((e) => [e.rotina, e.status, e.resumo])).toEqual([['estoque', 'OK', 'ok!'], ['lancar', 'Erro', 'Falhou: Sessão Expirada']]);
    expect(ex[1].fim).not.toBeNull();
  });

  it('uma rotina por vez no Tecnicon', async () => {
    const ordem: string[] = [];
    const lenta = (n: string) => async () => { ordem.push(`${n}+`); await new Promise((r) => setTimeout(r, 50)); ordem.push(`${n}-`); return { resumo: n }; };
    await Promise.all([executarRotina(prisma, 'a', lenta('a')), executarRotina(prisma, 'b', lenta('b'))]);
    expect(ordem).toEqual(['a+', 'a-', 'b+', 'b-']);
  });

  it('não grava credenciais no log', async () => {
    process.env.TECNICON_SENHA = 'segredo-123';
    await executarRotina(prisma, 'x', async () => { throw new Error('falhou com segredo-123 na tela'); });
    const e = await prisma.execucaoRotina.findFirstOrThrow();
    expect(JSON.stringify(e)).not.toContain('segredo-123');
    delete process.env.TECNICON_SENHA;
  });
});
