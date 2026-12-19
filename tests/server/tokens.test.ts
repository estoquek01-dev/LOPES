import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { gerarTokenDia, gerarTokenUsuario, setLiberarAgora, validarToken, tokenDoDia } from '@/server/tokens';
import { resetDb } from '../setup-db';
import { seedBase } from '../../prisma/seed-lib';

const dia = '2026-12-17';
const MSG = 'Token inválido para este usuário. Solicite o token correto ao responsável.';
const u = (login: string) => prisma.usuario.findUniqueOrThrow({ where: { login } });

describe('tokens do dia', () => {
  beforeEach(async () => { await resetDb(); await seedBase(prisma, {}); });

  it('só admin gera; token tem 6 dígitos', async () => {
    await expect(gerarTokenDia(await u('junior.muller'), dia)).rejects.toThrow('Seu usuário não tem acesso a esta função.');
    const t = await gerarTokenDia(await u('taina.bloss'), dia);
    expect(t).toMatch(/^\d{6}$/);
    expect((await tokenDoDia(dia))?.geradoPor).toBe('taina.bloss');
  });

  it('sem token, token errado ou pessoal de outro → recusado; geral e pessoal próprio valem', async () => {
    const adm = await u('taina.bloss'), junior = await u('junior.muller'), escher = await u('gustavo.escher');
    expect(await validarToken(junior, dia, '123456')).toEqual({ ok: false, msg: MSG });
    const geral = await gerarTokenDia(adm, dia);
    const pessoal = await gerarTokenUsuario(adm, dia, 390);
    expect(await validarToken(junior, dia, '')).toEqual({ ok: false, msg: MSG });
    expect(await validarToken(junior, dia, geral)).toEqual({ ok: true, tipo: 'geral' });
    expect(await validarToken(junior, dia, pessoal)).toEqual({ ok: true, tipo: 'pessoal' });
    if (pessoal !== geral) expect(await validarToken(escher, dia, pessoal)).toEqual({ ok: false, msg: MSG });
    expect(await validarToken(junior, '2026-12-18', geral)).toEqual({ ok: false, msg: MSG });
  });

  it('5 erros bloqueiam por 10 min, mesmo com o token certo', async () => {
    const adm = await u('taina.bloss'), j = await u('junior.muller');
    const geral = await gerarTokenDia(adm, dia);
    const errado = geral === '000000' ? '111111' : '000000';
    const t0 = new Date('2026-12-17T21:15:00Z');
    for (let i = 0; i < 4; i++) expect((await validarToken(j, dia, errado, t0)).ok).toBe(false);
    expect(await validarToken(j, dia, geral, t0)).toEqual({ ok: true, tipo: 'geral' }); // acerto zera a contagem
    for (let i = 0; i < 5; i++) await validarToken(j, dia, errado, t0);
    const r = await validarToken(j, dia, geral, new Date(t0.getTime() + 9 * 60e3));
    expect(r).toEqual({ ok: false, msg: 'Muitas tentativas com token errado. Tente de novo em 1 min.' });
    expect(await validarToken(j, dia, geral, new Date(t0.getTime() + 10 * 60e3 + 1))).toEqual({ ok: true, tipo: 'geral' });
  });

  it('tentativas em paralelo não furam o bloqueio: no máximo 5 avaliadas', async () => {
    const adm = await u('taina.bloss'), j = await u('junior.muller');
    const geral = await gerarTokenDia(adm, dia);
    const errado = geral === '000000' ? '111111' : '000000';
    const t0 = new Date('2026-12-17T21:15:00Z');
    await Promise.all(Array.from({ length: 12 }, () => validarToken(j, dia, errado, t0)));
    expect(await validarToken(j, dia, geral, t0)).toEqual({ ok: false, msg: 'Muitas tentativas com token errado. Tente de novo em 10 min.' });
  });

  it('liberar conferência agora (só admin) liga a flag do dia', async () => {
    const adm = await u('taina.bloss');
    await setLiberarAgora(adm, dia, true);
    expect((await tokenDoDia(dia))?.liberarAgora).toBe(true);
    await setLiberarAgora(adm, dia, false);
    expect((await tokenDoDia(dia))?.liberarAgora).toBe(false);
  });
});
