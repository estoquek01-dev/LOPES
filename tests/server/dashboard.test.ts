import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { dadosDashboard } from '@/server/dashboard';
import { baseConsumo, sp, usuario } from './helpers';

describe('dashboard (serviço)', () => {
  beforeEach(async () => {
    await baseConsumo();
    const ex = new Date('2026-12-17T11:00:00Z');
    await prisma.nfSaidaMensal.createMany({ data: [
      { mes: '2026-11', faturamento: 700000, diasFaturados: 20, diasNoMes: 30, diasCobertos: 30, extraidoEm: ex },
      { mes: '2026-12', faturamento: 325000, diasFaturados: 12, diasNoMes: 31, diasCobertos: 17, extraidoEm: ex },
    ] });
  });

  it('perfil sem comercial/admin é recusado', async () => {
    await expect(dadosDashboard(await usuario('juliano.grando'), {})).rejects.toMatchObject({ status: 403 });
  });

  it('padrão = mês atual; período inválido ignorado; invertido é trocado', async () => {
    const u = await usuario('junior.muller');
    const d = await dadosDashboard(u, {}, sp('10:00'));
    expect(d.periodo).toEqual({ ini: '2026-12', fim: '2026-12' });
    expect(d.meta).toMatchObject({ percentual: 50, meses: 1 });
    expect(d.parcial).toEqual({ mes: '2026-12', diasCobertos: 17 });
    expect((await dadosDashboard(u, { ini: '2026-12', fim: '2026-11' }, sp('10:00'))).periodo).toEqual({ ini: '2026-11', fim: '2026-12' });
    expect((await dadosDashboard(u, { ini: "2026-13'; drop", fim: null }, sp('10:00'))).periodo).toEqual({ ini: '2026-12', fim: '2026-12' });
    expect(d.meses).toEqual(['2026-11', '2026-12']);
  });
});
