import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { enviarCarrinho, estadoConsumo, alterarPedido, alternarConferencia, liberarBaixas } from '@/server/consumo';
import { gerarTokenDia, gerarTokenUsuario, setLiberarAgora } from '@/server/tokens';
import type { ItemCarrinho } from '@/lib/consumo/tipos';
import { baseConsumo, sp, usuario } from './helpers';

const item = (p: Partial<ItemCarrinho>): ItemCarrinho => ({ funcCod: 32, codigo: 85397, qtd: 1, destino: '1001', obs: '', ...p });

describe('retirada (serviço)', () => {
  beforeEach(baseConsumo);

  it('perfil consumo não retira em nome de outro', async () => {
    const j = await usuario('juliano.grando');
    await expect(enviarCarrinho(j, [item({ funcCod: 35 })], sp('10:00'))).rejects.toMatchObject({ status: 403 });
    expect((await enviarCarrinho(j, [item({})], sp('10:00'))).ok).toBe(1);
  });

  it('perfil comercial não usa o módulo', async () => {
    const u = await prisma.usuario.create({ data: { login: 'so.comercial', nome: 'X', perfis: ['comercial'] } });
    await expect(estadoConsumo(u)).rejects.toMatchObject({ status: 403 });
  });

  it('carrinho com 3 itens gera 3 pedidos; item inválido não impede os outros', async () => {
    const e = await usuario('junior.muller');
    const r = await enviarCarrinho(e, [item({}), item({ codigo: 99999 }), item({ codigo: 11, destino: '1006' }), item({ codigo: 22, destino: '1002' })], sp('10:00'));
    expect(r.ok).toBe(3);
    expect(r.erros).toEqual([{ idx: 1, msg: 'Informe um código de peça válido.' }]);
    const ps = await prisma.pedido.findMany({ orderBy: { codigo: 'asc' } });
    expect(ps.map((p) => [p.codigo, p.ciof, p.cr, p.status, p.dia])).toEqual([
      [11, 1006, 5, 'Aguardando', '2026-12-17'], [22, 1002, 94, 'Aguardando', '2026-12-17'], [85397, 1001, 94, 'Aguardando', '2026-12-17'],
    ]);
    expect(new Set(ps.map((p) => p.carrinho)).size).toBe(1);
  });

  it('destino 1005 é recusado', async () => {
    const r = await enviarCarrinho(await usuario('junior.muller'), [item({ destino: '1005' as never })], sp('10:00'));
    expect(r.erros[0].msg).toBe('Destino inválido.');
  });

  it('disponível desconta OS abertas e pendentes; acima disso é bloqueado', async () => {
    const e = await usuario('junior.muller');
    // saldo 10 − 2 na OS 900 = 8
    expect((await enviarCarrinho(e, [item({ qtd: 5 })], sp('10:00'))).ok).toBe(1);
    const r = await enviarCarrinho(e, [item({ qtd: 3.5 })], sp('10:01'));
    expect(r.erros[0].msg).toBe('Saldo insuficiente: disponível 3 UN.');
    const est = await estadoConsumo(e, sp('10:02'));
    expect(est.reservado[85397]).toBe(5);
  });

  it('duas gravações concorrentes da última unidade: só uma passa', async () => {
    const e = await usuario('junior.muller');
    const [a, b] = await Promise.all([
      enviarCarrinho(e, [item({ codigo: 22, qtd: 1 })], sp('10:00')),
      enviarCarrinho(e, [item({ codigo: 22, qtd: 1 })], sp('10:00')),
    ]);
    expect(a.ok + b.ok).toBe(1);
    expect(await prisma.pedido.count({ where: { codigo: 22 } })).toBe(1);
  });

  it('máquina com OS aberta → os_ref; mesma máquina no mesmo carrinho → mesma_os_de; senão 4 campos obrigatórios', async () => {
    const e = await usuario('junior.muller');
    const r1 = await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 206 })], sp('10:00'));
    expect(r1.ok).toBe(1);
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: r1.ids[0] } })).osRef).toBe(900);

    const sem4 = await enviarCarrinho(e, [item({ destino: 'maquina', maquinaCod: 190 })], sp('10:05'));
    expect(sem4.erros[0].msg).toBe('Informe se o atendimento é interno ou externo.');

    const r2 = await enviarCarrinho(e, [
      item({ destino: 'maquina', maquinaCod: 190, atendimento: 'Externo', manutencao: 'Preventiva', gravidade: 3, servico: 58 }),
      item({ codigo: 11, destino: 'maquina', maquinaCod: 190 }),
    ], sp('10:10'));
    expect(r2.ok).toBe(2);
    const [a, b] = await Promise.all(r2.ids.map((id) => prisma.pedido.findUniqueOrThrow({ where: { id } })));
    expect(b.mesmaOsDe).toBe(a.id);
    expect([b.atendimento, b.manutencao, b.gravidade, b.servico]).toEqual(['Externo', 'Preventiva', 3, 58]);
    expect(b.maquinaAbrev).toBe('COM006');

    // outro carrinho, mais tarde no mesmo dia: continua herdando o pedido de origem
    const r3 = await enviarCarrinho(e, [item({ codigo: 22, destino: 'maquina', maquinaCod: 190, atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 1 })], sp('11:00'));
    const c = await prisma.pedido.findUniqueOrThrow({ where: { id: r3.ids[0] } });
    expect(c.mesmaOsDe).toBe(a.id);
    expect(c.atendimento).toBe('Externo');
  });

  it('consumo vê só as próprias retiradas do dia; estoque vê todas', async () => {
    const e = await usuario('junior.muller'), j = await usuario('juliano.grando');
    await enviarCarrinho(e, [item({ funcCod: 35 }), item({ funcCod: 32, codigo: 11 })], sp('10:00'));
    expect((await estadoConsumo(j, sp('10:01'))).pedidosHoje.map((p) => p.funcCod)).toEqual([32]);
    expect((await estadoConsumo(e, sp('10:01'))).pedidosHoje).toHaveLength(2);
    const ej = await estadoConsumo(j, sp('10:01'));
    expect(ej.conferencias).toEqual([]);
    expect(ej.flags.conferencia).toBe(false);
  });
});

describe('alterar retirada', () => {
  beforeEach(baseConsumo);

  it('antes do lançamento altera o próprio pedido (0 → Removido)', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ qtd: 2 })], sp('10:00'));
    await alterarPedido(e, ids[0], { qtdNova: 0, motivo: 'Devolução de peça' }, sp('11:00'));
    const p = await prisma.pedido.findUniqueOrThrow({ where: { id: ids[0] } });
    expect(p.status).toBe('Removido');
    expect(p.historico).toMatchObject([{ de: 2, para: 0, motivo: 'Devolução de peça' }]);
  });

  it('depois do lançamento cria pedido de alteração', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ qtd: 2, destino: 'maquina', maquinaCod: 206 })], sp('10:00'));
    await prisma.pedido.update({ where: { id: ids[0] }, data: { status: 'Lançado', osNumero: 900 } });
    await alterarPedido(e, ids[0], { qtdNova: 1, motivo: 'Peça errada', obs: 'x' }, sp('11:00'));
    const alt = await prisma.pedido.findFirstOrThrow({ where: { tipo: 'alteracao' } });
    expect(alt).toMatchObject({ refId: ids[0], osNumero: 900, qtdAnterior: 2, qtdNova: 1, status: 'Aguardando' });
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: ids[0] } })).alteracaoPendente).toEqual({ qtd: 1, motivo: 'Peça errada', obs: 'x' });
  });

  it('bloqueado depois das 18h e para perfil consumo', async () => {
    const e = await usuario('junior.muller');
    const { ids } = await enviarCarrinho(e, [item({ qtd: 2 })], sp('10:00'));
    await expect(alterarPedido(e, ids[0], { qtdNova: 1, motivo: 'Outro' }, sp('18:00'))).rejects.toThrow('Depois das 18h as OS são encerradas. Fale com o responsável.');
    await expect(alterarPedido(await usuario('juliano.grando'), ids[0], { qtdNova: 1, motivo: 'Outro' }, sp('10:30'))).rejects.toMatchObject({ status: 403 });
  });
});

describe('conferência e liberação', () => {
  let token = '';
  beforeEach(async () => {
    await baseConsumo();
    token = await gerarTokenDia(await usuario('taina.bloss'), '2026-12-17');
  });
  const k1 = '2026-12-17_900_85397_1', k2 = '2026-12-17_900_11_1';

  it('antes das 18h10 não confirma (salvo liberarAgora ou confLivre)', async () => {
    const j = await usuario('junior.muller');
    await expect(alternarConferencia(j, k1, token, sp('18:09'))).rejects.toThrow('A conferência começa às 18h10.');
    expect((await alternarConferencia(await usuario('matheus.escobar'), k1, token, sp('15:00'))).confirmado).toBe(true);
    await setLiberarAgora(await usuario('taina.bloss'), '2026-12-17', true);
    expect((await alternarConferencia(j, k2, token, sp('15:00'))).confirmado).toBe(true);
  });

  it('token errado ou pessoal de outro usuário → recusado', async () => {
    const j = await usuario('junior.muller'), g = await usuario('gustavo.escher');
    const pessoalJunior = await gerarTokenUsuario(await usuario('taina.bloss'), '2026-12-17', 390);
    await expect(alternarConferencia(j, k1, '', sp('18:30'))).rejects.toThrow('Token inválido para este usuário. Solicite o token correto ao responsável.');
    if (pessoalJunior !== token) await expect(alternarConferencia(g, k1, pessoalJunior, sp('18:30'))).rejects.toThrow('Token inválido');
    expect((await alternarConferencia(j, k1, pessoalJunior, sp('18:30'))).confirmado).toBe(true);
    expect((await prisma.conferencia.findUniqueOrThrow({ where: { chave: k1 } })).tipoToken).toBe('pessoal');
  });

  it('perfil consumo não confirma', async () => {
    await expect(alternarConferencia(await usuario('juliano.grando'), k1, token, sp('18:30'))).rejects.toMatchObject({ status: 403 });
  });

  it('libera só OS 100% confirmada; liberar de novo mantém a anterior; item novo pede nova confirmação', async () => {
    const j = await usuario('junior.muller');
    await alternarConferencia(j, k1, token, sp('18:30'));
    await expect(liberarBaixas(j, token, sp('18:31'))).rejects.toThrow('Nenhuma OS nova com todos os itens confirmados.');
    await alternarConferencia(j, k2, token, sp('18:32'));
    expect(await liberarBaixas(j, token, sp('18:33'))).toEqual({ liberadas: [900], total: 1 });
    await expect(alternarConferencia(j, k1, token, sp('18:34'))).rejects.toThrow('Esta OS já foi liberada para fechamento.');

    // segunda OS liberada depois mantém a 900
    await prisma.osAberta.create({ data: { numero: 901, cmaq: 190, maquina: 'COMPACTADOR', itens: { create: [{ ordem: 1, codigo: 22, produto: 'LUVA', qtd: 1 }] } } });
    await alternarConferencia(j, '2026-12-17_901_22_1', token, sp('18:40'));
    expect(await liberarBaixas(j, token, sp('18:41'))).toEqual({ liberadas: [901], total: 2 });

    // OS 900 ganha item novo → volta a pedir confirmação desse item
    await prisma.osItem.create({ data: { osNumero: 900, ordem: 3, codigo: 85397, produto: 'FILTRO DE AR', qtd: 1 } });
    const r = await alternarConferencia(j, '2026-12-17_900_85397_2', token, sp('18:50'));
    expect(r.confirmado).toBe(true);
    expect(await liberarBaixas(j, token, sp('18:51'))).toEqual({ liberadas: [900], total: 2 });
    const f = await prisma.fechamento.findUniqueOrThrow({ where: { dia: '2026-12-17' } });
    expect((f.os as { numero: number; itens: unknown[] }[]).find((o) => o.numero === 900)?.itens).toHaveLength(3);
  });

  it('OS com pedido pendente de lançamento não é liberada', async () => {
    const j = await usuario('junior.muller');
    await enviarCarrinho(j, [item({ codigo: 22, destino: 'maquina', maquinaCod: 206 })], sp('17:00'));
    await alternarConferencia(j, k1, token, sp('18:30'));
    await alternarConferencia(j, k2, token, sp('18:30'));
    await expect(liberarBaixas(j, token, sp('18:31'))).rejects.toThrow('Nenhuma OS nova');
  });
});
