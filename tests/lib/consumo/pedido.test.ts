import { describe, it, expect } from 'vitest';
import { validarItem, resolverMaquina, aplicarAlteracao } from '@/lib/consumo/pedido';
import { os, ped } from './fixtures';

const base = { funcCod: 32, codigo: 85397, qtd: 1, destino: '1001', obs: '' };
const ctxOk = { funcionarioOk: true, peca: { cod: 85397, unidade: 'UN' }, disponivel: 5, maquinaOk: true, nova: false };

describe('validarItem', () => {
  it('aceita item válido', () => expect(validarItem(base, ctxOk)).toBeNull());
  it('exige funcionário, peça, quantidade e destino', () => {
    expect(validarItem(base, { ...ctxOk, funcionarioOk: false })).toBe('Informe quem está retirando (escolha da lista).');
    expect(validarItem(base, { ...ctxOk, peca: null })).toBe('Informe um código de peça válido.');
    expect(validarItem({ ...base, qtd: 0 }, ctxOk)).toBe('Informe a quantidade.');
    expect(validarItem({ ...base, destino: undefined }, ctxOk)).toBe('Escolha o destino.');
  });
  it('bloqueia quantidade acima do disponível', () => {
    expect(validarItem({ ...base, qtd: 6 }, ctxOk)).toBe('Saldo insuficiente: disponível 5 UN.');
  });
  it('não aceita destino 1005 nem outros fora da lista', () => {
    expect(validarItem({ ...base, destino: '1005' }, ctxOk)).toBe('Destino inválido.');
    expect(validarItem({ ...base, destino: 'xyz' }, ctxOk)).toBe('Destino inválido.');
  });
  it('máquina: exige máquina e, para OS nova, os 4 campos', () => {
    const m = { ...base, destino: 'maquina', maquinaCod: 206 };
    expect(validarItem(m, { ...ctxOk, maquinaOk: false })).toBe('Escolha a máquina.');
    expect(validarItem(m, { ...ctxOk, nova: true })).toBe('Informe se o atendimento é interno ou externo.');
    expect(validarItem({ ...m, atendimento: 'Interno' }, { ...ctxOk, nova: true })).toBe('Informe se é corretiva ou preventiva.');
    expect(validarItem({ ...m, atendimento: 'Interno', manutencao: 'Corretiva' }, { ...ctxOk, nova: true })).toBe('Escolha a gravidade.');
    expect(validarItem({ ...m, atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1 }, { ...ctxOk, nova: true })).toBe('Escolha o tipo de serviço.');
    expect(validarItem({ ...m, atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 1 }, { ...ctxOk, nova: true })).toBeNull();
    expect(validarItem({ ...m, atendimento: 'Outro', manutencao: 'Corretiva', gravidade: 1, servico: 1 }, { ...ctxOk, nova: true })).toBe('Informe se o atendimento é interno ou externo.');
    expect(validarItem({ ...m, atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 9, servico: 1 }, { ...ctxOk, nova: true })).toBe('Escolha a gravidade.');
    expect(validarItem({ ...m, atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 4 }, { ...ctxOk, nova: true })).toBe('Escolha o tipo de serviço.');
  });
  it('observação até 120 caracteres', () => {
    expect(validarItem({ ...base, obs: 'x'.repeat(121) }, ctxOk)).toBe('Observação com no máximo 120 caracteres.');
  });
});

describe('resolverMaquina', () => {
  it('máquina com OS aberta → osRef', () => {
    expect(resolverMaquina(100, [os(55, 100)], [], '2026-12-17')).toEqual({ tipo: 'os', osRef: 55, obs: 'CORRETIVA INTERNA M100' });
  });
  it('máquina com pedido de hoje abrindo OS → mesma, herdando os 4 campos', () => {
    const p = ped({ id: 'abre', destino: 'maquina', maquinaCod: 300, atendimento: 'Externo', manutencao: 'Preventiva', gravidade: 2, servico: 58 });
    expect(resolverMaquina(300, [], [p], '2026-12-17')).toEqual({ tipo: 'mesma', mesmaOsDe: 'abre', atendimento: 'Externo', manutencao: 'Preventiva', gravidade: 2, servico: 58 });
  });
  it('pedido que herda (mesmaOsDe) aponta para o pedido de origem', () => {
    const a = ped({ id: 'a', destino: 'maquina', maquinaCod: 300, atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 1 });
    const b = ped({ id: 'b', destino: 'maquina', maquinaCod: 300, mesmaOsDe: 'a', atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 1, criadoEm: '2026-12-17T13:00:00.000Z' });
    expect(resolverMaquina(300, [], [b, a], '2026-12-17')).toMatchObject({ tipo: 'mesma', mesmaOsDe: 'a' });
  });
  it('ignora pedidos de outro dia, removidos, com erro ou já com OS', () => {
    const ps = [
      ped({ destino: 'maquina', maquinaCod: 300, dia: '2026-12-16', atendimento: 'Interno', manutencao: 'Corretiva', gravidade: 1, servico: 1 }),
      ped({ destino: 'maquina', maquinaCod: 300, status: 'Removido' }),
      ped({ destino: 'maquina', maquinaCod: 300, status: 'Erro' }),
      ped({ destino: 'maquina', maquinaCod: 300, status: 'Lançado', osNumero: 77 }),
    ];
    expect(resolverMaquina(300, [], ps, '2026-12-17')).toEqual({ tipo: 'nova' });
  });
});

describe('aplicarAlteracao', () => {
  const agora = '2026-12-17T15:00:00.000Z';
  it('pedido Aguardando: altera o próprio pedido; 0 → Removido', () => {
    const p = ped({ qtd: 2, status: 'Aguardando' });
    const r = aplicarAlteracao(p, { qtdNova: 0, motivo: 'Devolução de peça', obs: 'sobrou' }, { agora, disponivel: 0 });
    expect(r).toEqual({
      ok: true,
      atualizar: { qtd: 0, status: 'Removido', historico: [{ em: agora, de: 2, para: 0, motivo: 'Devolução de peça', obs: 'sobrou' }] },
      criarAlteracao: null,
    });
  });
  it('pedido Lançado: marca alteração pendente e cria pedido tipo alteracao', () => {
    const p = ped({ id: 'L1', qtd: 3, status: 'Lançado', destino: 'maquina', osNumero: 900, maquinaCod: 1 });
    const r = aplicarAlteracao(p, { qtdNova: 1, motivo: 'Peça errada', obs: '' }, { agora, disponivel: 0 });
    if (!r.ok) throw new Error(r.erro);
    expect(r.atualizar).toEqual({ alteracaoPendente: { qtd: 1, motivo: 'Peça errada', obs: '' }, historico: [{ em: agora, de: 3, para: 1, motivo: 'Peça errada', obs: '' }] });
    expect(r.criarAlteracao).toMatchObject({ tipo: 'alteracao', status: 'Aguardando', refId: 'L1', osNumero: 900, qtdAnterior: 3, qtdNova: 1, motivo: 'Peça errada', codigo: 85397 });
  });
  it('recusas', () => {
    const p = ped({ qtd: 2 });
    expect(aplicarAlteracao(p, { qtdNova: 1, motivo: '', obs: '' }, { agora, disponivel: 9 })).toEqual({ ok: false, erro: 'Informe o motivo.' });
    expect(aplicarAlteracao(p, { qtdNova: 1, motivo: 'Inventado', obs: '' }, { agora, disponivel: 9 })).toEqual({ ok: false, erro: 'Informe o motivo.' });
    expect(aplicarAlteracao(p, { qtdNova: 2, motivo: 'Outro', obs: '' }, { agora, disponivel: 9 })).toEqual({ ok: false, erro: 'Informe uma quantidade diferente.' });
    expect(aplicarAlteracao(p, { qtdNova: -1, motivo: 'Outro', obs: '' }, { agora, disponivel: 9 })).toEqual({ ok: false, erro: 'Informe uma quantidade diferente.' });
    expect(aplicarAlteracao(p, { qtdNova: 5, motivo: 'Outro', obs: '' }, { agora, disponivel: 2 })).toEqual({ ok: false, erro: 'Saldo insuficiente para aumentar.' });
    expect(aplicarAlteracao(ped({ status: 'Removido' }), { qtdNova: 3, motivo: 'Outro', obs: '' }, { agora, disponivel: 9 })).toEqual({ ok: false, erro: 'Esta retirada não pode ser alterada.' });
    expect(aplicarAlteracao(ped({ status: 'Lançado', alteracaoPendente: { qtd: 1, motivo: 'Outro', obs: '' } }), { qtdNova: 3, motivo: 'Outro', obs: '' }, { agora, disponivel: 9 })).toEqual({ ok: false, erro: 'Esta retirada não pode ser alterada.' });
  });
});
