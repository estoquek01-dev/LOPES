import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { prisma } from '@/server/db';
import { executarRotina, recuperarOrfas, redefinirPausa } from '../../worker/execucao';
import { ErroLoginTecnicon } from '../../worker/tecnicon/adapter';
import { resetDb } from '../setup-db';

describe('execução órfã', () => {
  beforeEach(resetDb);

  it('recuperarOrfas marca Rodando como Erro e devolve quantas; a próxima rotina roda', async () => {
    await prisma.execucaoRotina.create({ data: { rotina: 'lancar', status: 'Rodando' } });
    await prisma.execucaoRotina.create({ data: { rotina: 'estoque', status: 'Rodando' } });
    await prisma.execucaoRotina.create({ data: { rotina: 'estoque', status: 'OK', resumo: 'x' } });
    const n = await recuperarOrfas(prisma, new Date('2026-12-19T10:00:00Z'));
    expect(n).toBe(2);
    const ex = await prisma.execucaoRotina.findMany({ orderBy: { id: 'asc' } });
    expect(ex.map((e) => [e.status, e.resumo])).toEqual([['Erro', 'Interrompida (worker reiniciado)'], ['Erro', 'Interrompida (worker reiniciado)'], ['OK', 'x']]);
    expect(ex[0].fim).toEqual(new Date('2026-12-19T10:00:00Z'));
    let rodou = false;
    await executarRotina(prisma, 'dashboard', async () => { rodou = true; return { resumo: 'ok' }; });
    expect(rodou).toBe(true);
    expect((await prisma.execucaoRotina.findFirstOrThrow({ where: { rotina: 'dashboard' } })).status).toBe('OK');
  });
});

describe('login recusado pausa o worker', () => {
  beforeEach(async () => { redefinirPausa(); await resetDb(); });
  afterEach(() => redefinirPausa());

  it('depois de ErroLoginTecnicon, as próximas rotinas não chamam fn e gravam Erro', async () => {
    await executarRotina(prisma, 'estoque', async () => { throw new ErroLoginTecnicon(); });
    let chamadas = 0;
    await executarRotina(prisma, 'lancar', async () => { chamadas++; return { resumo: 'x' }; });
    await executarRotina(prisma, 'dashboard', async () => { chamadas++; return { resumo: 'x' }; });
    expect(chamadas).toBe(0);
    const ex = await prisma.execucaoRotina.findMany({ orderBy: { id: 'asc' } });
    expect(ex[0].resumo).toBe('Falhou: Login no Tecnicon recusado: verifique TECNICON_USUARIO/TECNICON_SENHA');
    expect(ex[1]).toMatchObject({ rotina: 'lancar', status: 'Erro', resumo: 'Pausado: login no Tecnicon recusado; corrija o .env e reinicie o worker' });
    expect(ex[2].status).toBe('Erro');
  });

  it('outros erros não pausam', async () => {
    await executarRotina(prisma, 'estoque', async () => { throw new Error('tela mudou'); });
    let chamadas = 0;
    await executarRotina(prisma, 'lancar', async () => { chamadas++; return { resumo: 'x' }; });
    expect(chamadas).toBe(1);
  });
});
