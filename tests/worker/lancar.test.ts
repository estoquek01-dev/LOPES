import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { enviarCarrinho } from '@/server/consumo';
import { lancarFila } from '../../worker/rotinas/lancar';
import { MockTecnicon } from '../../worker/tecnicon/mock';
import type { ItemCarrinho } from '@/lib/consumo/tipos';
import { baseConsumo, sp, usuario } from '../server/helpers';

const item = (p: Partial<ItemCarrinho>): ItemCarrinho => ({ funcCod: 32, codigo: 85397, qtd: 1, destino: '1001', obs: '', ...p });
const nova = { atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 1 } as const;

describe('rotina Lançar fila', () => {
  let tec: MockTecnicon;
  beforeEach(async () => {
    await baseConsumo();
    tec = new MockTecnicon();
    tec.abrirOS(900, 206, [{ codigo: 85397, produto: 'FILTRO DE AR', qtd: 2, func: 'JULIANO', funcCod: 32 }]);
    await prisma.crMaquina.create({ data: { grupo: 2, cr: 119 } });
  });

  it('consumo interno usa CIOF/CR da tabela e grava NF', async () => {
    const e = await usuario('junior.muller');
    await enviarCarrinho(e, [item({ destino: '1006', codigo: 22 })], sp('10:00'));
    const r = await lancarFila(tec, prisma, sp('12:00'));
    const p = await prisma.pedido.findFirstOrThrow();
    expect(p).toMatchObject({ status: 'Lançado', nf: '100', nfSequencial: '9100' });
    expect(tec.consumos[0].d).toMatchObject({ ciof: 1006, cr: 5, item: { codigo: 22, qtd: 1, funcCod: 32 } });
    expect(r.resumo).toContain('1 lançado(s)');
  });

  it('CIOF 1005 vira Erro e não chega ao Tecnicon', async () => {
    const e = await usuario('junior.muller');
    await prisma.pedido.create({ data: { tipo: 'consumo', dia: '2026-12-17', criadoPor: e.id, status: 'Aguardando', funcCod: 32, funcNome: 'J', codigo: 22, produto: 'LUVA', un: 'PR', qtd: 1, destino: '1005', ciof: 1005, cr: 94 } });
    await lancarFila(tec, prisma, sp('12:00'));
    expect(await prisma.pedido.findFirstOrThrow()).toMatchObject({ status: 'Erro', erro: 'CIOF 1005 (Ferramentas) não deve ser usado' });
    expect(tec.consumos).toHaveLength(0);
  });

  it('máquina com OS aberta: só inclui o produto; mesmo carrinho p/ máquina nova = uma OS só', async () => {
    const e = await usuario('junior.muller');
    await enviarCarrinho(e, [
      item({ destino: 'maquina', maquinaCod: 206 }),
      item({ codigo: 11, destino: 'maquina', maquinaCod: 190, ...nova }),
      item({ codigo: 22, destino: 'maquina', maquinaCod: 190 }),
    ], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    const ps = await prisma.pedido.findMany({ orderBy: { codigo: 'asc' } });
    expect(ps.every((p) => p.status === 'Lançado')).toBe(true);
    const nOS = ps.find((p) => p.codigo === 11)!.osNumero!;
    expect(ps.find((p) => p.codigo === 22)!.osNumero).toBe(nOS);
    expect(ps.find((p) => p.codigo === 85397)!.osNumero).toBe(900);
    expect(tec.chamadas.filter((c) => c.startsWith('criarOS'))).toHaveLength(1);
    const os = tec.os.get(nOS)!;
    expect(os.dados).toMatchObject({ cmaq: 190, cr: 115, tarefa: 48, urgencia: 2, gravidade: 1, tendencia: 1, funcCod: 32, obs: 'CORRETIVA INTERNA COMPACTADOR DE SOLO SP65' });
    // OS abertas regravadas com itens completos
    const itens = await prisma.osItem.findMany({ where: { osNumero: nOS }, orderBy: { ordem: 'asc' } });
    expect(itens.map((i) => i.codigo)).toEqual([11, 22]);
    expect((await prisma.estadoSync.findUniqueOrThrow({ where: { id: 'estado' } })).osAtualizadoEm).toEqual(sp('12:00'));
  });

  it('PTA usa a abreviatura na observação; preventiva externa = tarefa 65, urgência 1', async () => {
    const e = await usuario('junior.muller');
    tec.os.clear();
    await prisma.osAberta.deleteMany();
    await prisma.crMaquina.upsert({ where: { maquinaCod: 206 }, create: { maquinaCod: 206, cr: 107 }, update: { cr: 107 } });
    await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 206, atendimento: 'Externo', manutencao: 'Preventiva', gravidade: 4, servico: 58, obs: 'cliente X' })], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    const os = [...tec.os.values()][0];
    expect(os.dados).toMatchObject({ cr: 107, tarefa: 65, urgencia: 1, gravidade: 4, tendencia: 58, obs: 'PREVENTIVA EXTERNA PTA001 cliente X' });
  });

  it('sem CR mapeado → Erro, e um erro não para os outros pedidos', async () => {
    const e = await usuario('junior.muller');
    await prisma.crMaquina.deleteMany();
    await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 190, ...nova }), item({ codigo: 22 })], sp('10:00'));
    const r = await lancarFila(tec, prisma, sp('12:00'));
    const ps = await prisma.pedido.findMany({ orderBy: { codigo: 'asc' } });
    expect(ps.map((p) => [p.codigo, p.status, p.erro])).toEqual([[22, 'Lançado', null], [85397, 'Erro', 'CR não mapeado para a máquina 190']]);
    expect(r.resumo).toContain('1 com erro');
  });

  it('CR fora de 95/107–126 é recusado', async () => {
    const e = await usuario('junior.muller');
    await prisma.crMaquina.updateMany({ data: { cr: 40 } });
    await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 190, ...nova })], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    expect((await prisma.pedido.findFirstOrThrow()).erro).toBe('CR 40 inválido para OS (use 95 ou 107 a 126)');
  });

  it('pedido em Processando de rodada interrompida vira Erro, sem relançar', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ codigo: 22 })], sp('10:00'));
    await prisma.pedido.update({ where: { id: ids[0] }, data: { status: 'Processando' } });
    await lancarFila(tec, prisma, sp('12:00'));
    expect(await prisma.pedido.findFirstOrThrow()).toMatchObject({ status: 'Erro', erro: 'Interrompido durante o lançamento; conferir no Tecnicon' });
    expect(tec.consumos).toHaveLength(0);
  });

  it('alteração em OS: ajusta no Tecnicon e atualiza o pedido original', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 206, qtd: 3 })], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    const { alterarPedido } = await import('@/server/consumo');
    await alterarPedido(e, ids[0], { qtdNova: 1, motivo: 'Devolução de peça' }, sp('13:00'));
    await lancarFila(tec, prisma, sp('15:00'));
    const orig = await prisma.pedido.findUniqueOrThrow({ where: { id: ids[0] } });
    expect(orig).toMatchObject({ qtd: 1, status: 'Lançado', alteracaoPendente: null });
    expect(tec.os.get(900)!.produtos.map((p) => [p.codigo, p.qtd])).toEqual([[85397, 2], [85397, 1]]);
    expect((await prisma.pedido.findFirstOrThrow({ where: { tipo: 'alteracao' } })).status).toBe('Lançado');
  });

  it('alteração para 0 em consumo interno remove o pedido original', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ codigo: 22 })], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    const { alterarPedido } = await import('@/server/consumo');
    await alterarPedido(e, ids[0], { qtdNova: 0, motivo: 'Peça errada' }, sp('13:00'));
    await lancarFila(tec, prisma, sp('15:00'));
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: ids[0] } })).status).toBe('Removido');
    expect(tec.consumos[0].qtd).toBe(0);
  });

  it('sem pedidos: só a rodada final regrava as OS abertas', async () => {
    expect((await lancarFila(tec, prisma, sp('12:00'))).resumo).toBe('Nenhum pedido aguardando.');
    expect(tec.chamadas).toEqual([]);
    await lancarFila(tec, prisma, sp('18:00'), { rodadaFinal: true });
    expect(await prisma.osAberta.count()).toBe(1);
  });

  it('falha ao ler itens de uma OS: grava itens vazios e avisa', async () => {
    tec.falhar.produtosDaOS = () => 'tela não abriu';
    const r = await lancarFila(tec, prisma, sp('18:00'), { rodadaFinal: true });
    expect(await prisma.osItem.count()).toBe(0);
    expect(r.resumo).toContain('Não foi possível ler os itens da OS 900');
  });

  it('criarOS falha depois de salvar: não abre segunda OS na mesma rodada; demais pedidos da máquina esperam', async () => {
    const e = await usuario('junior.muller');
    tec.falhar.criarOS = (d) => { tec.abrirOS(7777, (d as { cmaq: number }).cmaq); return 'número da OS não lido'; };
    await enviarCarrinho(e, [item({ codigo: 11, destino: 'maquina', maquinaCod: 190, ...nova }), item({ codigo: 22, destino: 'maquina', maquinaCod: 190 })], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    const ps = await prisma.pedido.findMany({ orderBy: { codigo: 'asc' } });
    expect(ps.map((p) => [p.codigo, p.status, p.erro])).toEqual([[11, 'Erro', 'número da OS não lido'], [22, 'Aguardando', null]]);
    expect([...tec.os.values()].filter((o) => o.cmaq === 190)).toHaveLength(1);
    tec.falhar = {};
    await lancarFila(tec, prisma, sp('15:00'));
    expect(await prisma.pedido.findFirstOrThrow({ where: { codigo: 22 } })).toMatchObject({ status: 'Lançado', osNumero: 7777 });
  });

  it('alteração que falha: original volta a poder ser alterado e mostra o erro', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 206, qtd: 3 })], sp('10:00'));
    await lancarFila(tec, prisma, sp('12:00'));
    const { alterarPedido } = await import('@/server/consumo');
    await alterarPedido(e, ids[0], { qtdNova: 1, motivo: 'Devolução de peça' }, sp('13:00'));
    tec.falhar.alterarProdutoOS = () => 'ainda não mapeada';
    await lancarFila(tec, prisma, sp('15:00'));
    expect(await prisma.pedido.findFirstOrThrow({ where: { tipo: 'alteracao' } })).toMatchObject({ status: 'Erro', erro: 'ainda não mapeada' });
    expect(await prisma.pedido.findUniqueOrThrow({ where: { id: ids[0] } })).toMatchObject({ status: 'Lançado', qtd: 3, alteracaoPendente: null, erro: 'Alteração para 1 não aplicada: ainda não mapeada' });
  });
});

