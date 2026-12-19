import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { enviarCarrinho } from '@/server/consumo';
import { rodar } from '../../worker/rotinas';
import { politicaTecnicon } from '../../worker/tecnicon/fabrica';
import { MockTecnicon } from '../../worker/tecnicon/mock';
import { baseConsumo, sp, usuario } from '../server/helpers';

describe('política do Tecnicon', () => {
  it('simulado só fora de produção', () => {
    expect(politicaTecnicon({ TECNICON_MODE: 'mock' })).toEqual({ modo: 'simulado', escrita: true });
    expect(politicaTecnicon({})).toEqual({ modo: 'simulado', escrita: true });
    expect(() => politicaTecnicon({ NODE_ENV: 'production', TECNICON_MODE: 'mock' })).toThrow('Em produção use TECNICON_MODE=real');
    expect(() => politicaTecnicon({ NODE_ENV: 'production' })).toThrow('Em produção use TECNICON_MODE=real');
  });
  it('real: escrita só com TECNICON_ALLOW_WRITES=true', () => {
    expect(politicaTecnicon({ NODE_ENV: 'production', TECNICON_MODE: 'real' })).toEqual({ modo: 'real', escrita: false });
    expect(politicaTecnicon({ TECNICON_MODE: 'real', TECNICON_ALLOW_WRITES: 'true' })).toEqual({ modo: 'real', escrita: true });
  });
});

describe('rotinas com escrita desligada', () => {
  let tec: MockTecnicon;
  beforeEach(async () => {
    await baseConsumo();
    tec = new MockTecnicon();
    tec.abrirOS(900, 206);
  });

  it('lançar não toca nos pedidos (ficam Aguardando) e só regrava as OS abertas', async () => {
    const e = await usuario('junior.muller');
    await enviarCarrinho(e, [{ funcCod: 32, codigo: 22, qtd: 1, destino: '1001', obs: '' }], sp('10:00'));
    const r = await rodar('lancar', tec, prisma, sp('12:00'), { escrita: false });
    expect(r.resumo).toContain('Escrita no Tecnicon desligada');
    expect((await prisma.pedido.findFirstOrThrow()).status).toBe('Aguardando');
    expect(tec.consumos).toHaveLength(0);
    expect(await prisma.osAberta.count()).toBe(1);
  });

  it('fechar não roda', async () => {
    const r = await rodar('fechar', tec, prisma, sp('18:47'), { escrita: false });
    expect(r.resumo).toContain('Escrita no Tecnicon desligada');
    expect(tec.chamadas).toEqual([]);
  });
});
