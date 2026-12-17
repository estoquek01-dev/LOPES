import { describe, it, expect, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';
import { prisma } from '@/server/db';
import { fecharConferidas } from '../../worker/rotinas/fechar';
import { MockTecnicon } from '../../worker/tecnicon/mock';
import { baseConsumo, sp, usuario } from '../server/helpers';

const dia = '2026-12-17';
async function liberar(os: { numero: number; cmaq: number; itens: [number, number][] }[]) {
  await prisma.fechamento.create({ data: {
    dia, status: 'Liberado', liberadoEm: sp('18:30'), liberadoPor: { c: 41, n: 'MATHEUS' },
    os: os.map((o) => ({ numero: o.numero, cmaq: o.cmaq, maquina: 'M', itens: o.itens.map(([codigo, qtd]) => ({ codigo, produto: 'P', qtd, confPor: 'MATHEUS' })) })),
  } });
}

describe('rotina Fechar OS conferidas', () => {
  let tec: MockTecnicon;
  beforeEach(async () => {
    await baseConsumo();
    tec = new MockTecnicon();
    tec.abrirOS(900, 206, [
      { codigo: 85397, produto: 'FILTRO', qtd: 2, func: 'JULIANO', funcCod: 32 },
      { codigo: 11, produto: 'GRAXA', qtd: 1, func: 'JOCEMAR', funcCod: 35 },
      { codigo: 22, produto: 'LUVA', qtd: 0, func: 'YASIR', funcCod: 52 },
    ]);
    tec.abrirOS(901, 190, [{ codigo: 85397, produto: 'FILTRO', qtd: 1, func: 'JULIANO', funcCod: 32 }, { codigo: 85397, produto: 'FILTRO', qtd: 1, func: 'X', funcCod: 38 }]);
  });

  it('nada liberado → termina', async () => {
    expect((await fecharConferidas(tec, prisma, sp('18:47'))).resumo).toBe('Nada liberado para fechamento');
  });

  it('fecha com o funcionário da última peça com qtd > 0; não fecha se Produtos ≠ confirmados', async () => {
    await liberar([
      { numero: 900, cmaq: 206, itens: [[85397, 2], [11, 1], [22, 0]] },
      { numero: 901, cmaq: 190, itens: [[85397, 1]] },
    ]);
    const r = await fecharConferidas(tec, prisma, sp('18:47'));
    expect(tec.os.get(900)!.status).toBe('F');
    expect(tec.os.get(900)!.fechadaPor).toBe(35);
    expect(tec.os.get(901)!.status).toBe('A');
    const f = await prisma.fechamento.findUniqueOrThrow({ where: { dia } });
    expect(f.status).toBe('Concluído');
    expect(f.resultado).toEqual({ 900: { fechada: true }, 901: { fechada: false, motivo: 'produto 85397 no Tecnicon não foi confirmado' } });
    expect(await prisma.osAberta.findUnique({ where: { numero: 900 } })).toBeNull();
    expect(r.resumo).toBe('1 OS fechada(s): 900. Não fechadas: 901 (produto 85397 no Tecnicon não foi confirmado).');
  });

  it('quantidade diferente também impede', async () => {
    await liberar([{ numero: 900, cmaq: 206, itens: [[85397, 1], [11, 1], [22, 0]] }]);
    await fecharConferidas(tec, prisma, sp('18:47'));
    expect(tec.os.get(900)!.status).toBe('A');
    const f = await prisma.fechamento.findUniqueOrThrow({ where: { dia } });
    expect(f.resultado).toEqual({ 900: { fechada: false, motivo: 'produto 85397: Tecnicon tem 2, confirmado 1' } });
  });

  it('pula OS com pedido pendente de lançamento', async () => {
    const e = await usuario('junior.muller');
    await prisma.pedido.create({ data: { tipo: 'consumo', dia, criadoPor: e.id, status: 'Aguardando', funcCod: 32, funcNome: 'J', codigo: 22, produto: 'LUVA', un: 'PR', qtd: 1, destino: 'maquina', maquinaCod: 206, osRef: 900 } });
    await liberar([{ numero: 900, cmaq: 206, itens: [[85397, 2], [11, 1], [22, 0]] }]);
    await fecharConferidas(tec, prisma, sp('18:47'));
    expect(tec.os.get(900)!.status).toBe('A');
    expect((await prisma.fechamento.findUniqueOrThrow({ where: { dia } })).resultado).toEqual({ 900: { fechada: false, motivo: 'item ainda não lançado' } });
  });

  it('OS que não está mais aberta no Tecnicon não é fechada de novo', async () => {
    await liberar([{ numero: 777, cmaq: 1, itens: [[1, 1]] }]);
    await fecharConferidas(tec, prisma, sp('18:47'));
    expect((await prisma.fechamento.findUniqueOrThrow({ where: { dia } })).resultado).toEqual({ 777: { fechada: false, motivo: 'OS não está aberta no Tecnicon' } });
    expect(tec.chamadas.some((c) => c.startsWith('fechar'))).toBe(false);
  });

  it('liberação durante o fechamento não se perde: fica Liberado e a próxima rodada fecha o resto', async () => {
    await liberar([{ numero: 900, cmaq: 206, itens: [[85397, 2], [11, 1], [22, 0]] }]);
    const fecharOrig = tec.fecharOS.bind(tec);
    tec.fecharOS = async (n, f) => {
      const atual = await prisma.fechamento.findUniqueOrThrow({ where: { dia } });
      await prisma.fechamento.update({ where: { dia }, data: { liberadoEm: sp('18:50'), resultado: Prisma.DbNull, os: [...(atual.os as object[]), { numero: 901, cmaq: 190, maquina: 'M', itens: [{ codigo: 85397, produto: 'P', qtd: 1, confPor: 'M' }, { codigo: 85397, produto: 'P', qtd: 1, confPor: 'M' }] }] } });
      tec.fecharOS = fecharOrig;
      return fecharOrig(n, f);
    };
    await fecharConferidas(tec, prisma, sp('18:47'));
    let f = await prisma.fechamento.findUniqueOrThrow({ where: { dia } });
    expect(f.status).toBe('Liberado');
    expect(f.resultado).toEqual({ 900: { fechada: true } });
    await fecharConferidas(tec, prisma, sp('19:47'));
    f = await prisma.fechamento.findUniqueOrThrow({ where: { dia } });
    expect(f.status).toBe('Concluído');
    expect(f.resultado).toEqual({ 900: { fechada: true }, 901: { fechada: true } });
    expect(tec.os.get(901)!.status).toBe('F');
  });
});

