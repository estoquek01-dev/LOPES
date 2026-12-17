import { Prisma, type PrismaClient } from '@prisma/client';

let fila: Promise<unknown> = Promise.resolve();

/** Tira das mensagens qualquer valor de credencial do ambiente. */
export function semSegredos(s: string) {
  let out = s;
  for (const k of ['TECNICON_SENHA', 'TECNICON_USUARIO', 'DATABASE_URL', 'SEED_ADMIN_PASSWORD']) {
    const v = process.env[k];
    if (v && v.length >= 3) out = out.split(v).join('***');
  }
  return out;
}

const LEASE_MS = 2 * 3600e3;

/**
 * Roda uma rotina com log em execucoes_rotina. Uma por vez: fila no processo e, entre processos,
 * recusa se outra execução está "Rodando" há menos de 2 h (rode um único worker).
 */
export function executarRotina(prisma: PrismaClient, rotina: string, fn: () => Promise<{ resumo: string; detalhes?: unknown }>) {
  const run = fila.then(async () => {
    const ex = await prisma.execucaoRotina.create({ data: { rotina, status: 'Rodando' } });
    try {
      const outra = await prisma.execucaoRotina.findFirst({ where: { status: 'Rodando', id: { not: ex.id }, inicio: { gt: new Date(Date.now() - LEASE_MS) } } });
      if (outra) throw new Error(`Outra rotina está usando o Tecnicon (${outra.rotina})`);
      const r = await fn();
      await prisma.execucaoRotina.update({
        where: { id: ex.id },
        data: { status: 'OK', fim: new Date(), resumo: semSegredos(r.resumo), detalhes: r.detalhes === undefined ? Prisma.DbNull : (JSON.parse(semSegredos(JSON.stringify(r.detalhes))) as Prisma.InputJsonValue) },
      });
    } catch (e) {
      const msg = semSegredos(e instanceof Error ? e.message : String(e)).slice(0, 300);
      await prisma.execucaoRotina.update({ where: { id: ex.id }, data: { status: 'Erro', fim: new Date(), resumo: `Falhou: ${msg}`, erros: [msg] } });
    }
  });
  fila = run.catch(() => {});
  return run;
}
