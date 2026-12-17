/* Worker: agenda as rotinas do Tecnicon (America/Sao_Paulo, seg–sex).
   Uso: npm run worker            → agenda
        npm run worker -- lancar  → roda uma rotina agora e sai */
import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';
import { AGENDA, type NomeRotina } from './agenda';
import { executarRotina } from './execucao';
import { rodar } from './rotinas';
import { criarTecnicon } from './tecnicon/fabrica';

const prisma = new PrismaClient();
const modo = process.env.TECNICON_MODE === 'real' ? `real${process.env.TECNICON_ALLOW_WRITES === 'true' ? ' (com escrita)' : ' (somente leitura)'}` : 'simulado';

async function uma(nome: NomeRotina) {
  await executarRotina(prisma, nome, async () => {
    const tec = await criarTecnicon();
    try { return await rodar(nome, tec, prisma); } finally { await tec.encerrar(); }
  });
  const ult = await prisma.execucaoRotina.findFirst({ where: { rotina: nome }, orderBy: { id: 'desc' } });
  console.log(`[worker] ${nome}: ${ult?.status} — ${ult?.resumo}`);
}

const arg = process.argv[2] as NomeRotina | undefined;
if (arg) {
  if (!AGENDA.some((a) => a.rotina === arg)) { console.error(`Rotina desconhecida: ${arg}`); process.exit(1); }
  console.log(`[worker] Tecnicon ${modo}`);
  await uma(arg);
  await prisma.$disconnect();
} else {
  console.log(`[worker] Tecnicon ${modo}. Agenda:`);
  for (const a of AGENDA) {
    console.log(`  ${a.cron.padEnd(24)} ${a.descricao}`);
    cron.schedule(a.cron, () => { uma(a.rotina).catch((e) => console.error('[worker]', e instanceof Error ? e.message : e)); }, { timezone: 'America/Sao_Paulo', name: a.rotina });
  }
}
