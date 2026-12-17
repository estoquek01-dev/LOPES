import { describe, it, expect } from 'vitest';
import { itensComChave, statusConf, jaLiberada, mesclarLiberacao, osParaLiberar } from '@/lib/consumo/conferencia';
import type { FechamentoV } from '@/lib/consumo/tipos';
import { os, ped } from './fixtures';

const dia = '2026-12-17';

describe('conferência', () => {
  it('chave {dia}_{OS}_{código}_{n} com ocorrência', () => {
    const o = os(123, 1, [[85397, 1], [11, 2], [85397, 3]]);
    expect(itensComChave(dia, o).map((i) => i.key)).toEqual(['2026-12-17_123_85397_1', '2026-12-17_123_11_1', '2026-12-17_123_85397_2']);
  });

  it('situação da OS', () => {
    const o = os(5, 1, [[1, 1], [2, 1]]);
    const k = itensComChave(dia, o).map((i) => i.key);
    expect(statusConf(dia, { os: null, pend: [] }, new Set())).toMatchObject({ ok: false, motivo: 'OS ainda não aberta no Tecnicon' });
    expect(statusConf(dia, { os: o, pend: [ped({})] }, new Set(k))).toMatchObject({ ok: false, motivo: 'Tem item aguardando lançamento' });
    expect(statusConf(dia, { os: os(6, 1), pend: [] }, new Set())).toMatchObject({ ok: false, motivo: 'OS sem itens' });
    expect(statusConf(dia, { os: o, pend: [] }, new Set([k[0]]))).toEqual({ ok: false, motivo: 'Faltam 1 item(ns) a confirmar', n: 1, t: 2 });
    expect(statusConf(dia, { os: o, pend: [] }, new Set(k))).toEqual({ ok: true, motivo: '', n: 2, t: 2 });
  });

  const fech = (os: FechamentoV['os'], status: FechamentoV['status'] = 'Liberado'): FechamentoV => ({
    dia, status, liberadoEm: '2026-12-17T21:20:00.000Z', liberadoPor: { c: 41, n: 'MATHEUS' }, os, resultado: null, concluidoEm: null, historico: [],
  });
  const it1 = { codigo: 1, produto: 'P1', qtd: 1, confPor: 'MATHEUS' };

  it('OS liberada que ganha item novo volta a ficar pendente', () => {
    const f = fech([{ numero: 5, cmaq: 1, maquina: 'M', itens: [it1] }]);
    expect(jaLiberada(os(5, 1, [[1, 1]]), f)).toBe(true);
    expect(jaLiberada(os(5, 1, [[1, 1], [2, 1]]), f)).toBe(false);
    expect(jaLiberada(os(5, 1, [[1, 1]]), fech(f.os, 'Concluído'))).toBe(false);
    expect(jaLiberada(os(6, 1, [[1, 1]]), f)).toBe(false);
  });

  it('liberar de novo mantém as liberações anteriores do dia', () => {
    const ant = fech([{ numero: 5, cmaq: 1, maquina: 'M', itens: [it1] }]);
    const nova = mesclarLiberacao(ant, [{ numero: 7, cmaq: 2, maquina: 'N', itens: [it1] }], { dia, agora: '2026-12-17T22:00:00.000Z', por: { c: 16, n: 'GUSTAVO' } });
    expect(nova.status).toBe('Liberado');
    expect(nova.os.map((o) => o.numero)).toEqual([5, 7]);
    expect(nova.liberadoPor).toEqual({ c: 16, n: 'GUSTAVO' });
    expect(nova.historico).toHaveLength(1);
  });

  it('re-liberar a mesma OS substitui a entrada antiga (com os itens atuais)', () => {
    const ant = fech([{ numero: 5, cmaq: 1, maquina: 'M', itens: [it1] }]);
    const nova = mesclarLiberacao(ant, [{ numero: 5, cmaq: 1, maquina: 'M', itens: [it1, { ...it1, codigo: 2 }] }], { dia, agora: 'x', por: { c: 16, n: 'G' } });
    expect(nova.os).toHaveLength(1);
    expect(nova.os[0].itens).toHaveLength(2);
  });

  it('depois de Concluído, uma nova liberação começa do zero', () => {
    const ant = fech([{ numero: 5, cmaq: 1, maquina: 'M', itens: [it1] }], 'Concluído');
    const nova = mesclarLiberacao(ant, [{ numero: 7, cmaq: 2, maquina: 'N', itens: [it1] }], { dia, agora: 'x', por: { c: 16, n: 'G' } });
    expect(nova.os.map((o) => o.numero)).toEqual([7]);
  });

  it('osParaLiberar: só OS 100% confirmadas, sem pendente e ainda não liberadas', () => {
    const a = os(5, 1, [[1, 1]]), b = os(6, 2, [[1, 1]]), c = os(7, 3, [[1, 1]]);
    const conf = new Map([...itensComChave(dia, a), ...itensComChave(dia, b), ...itensComChave(dia, c)].map((i) => [i.key, 'MATHEUS'] as [string, string]));
    const f = fech([{ numero: 7, cmaq: 3, maquina: 'M', itens: [it1] }]);
    const prontas = osParaLiberar(dia, [{ os: a, pend: [] }, { os: b, pend: [ped({})] }, { os: c, pend: [] }], conf, f);
    expect(prontas[0].itens).toEqual([{ codigo: 1, produto: 'P1', qtd: 1, confPor: 'MATHEUS' }]);
    expect(prontas.map((p) => p.numero)).toEqual([5]);
  });
});
