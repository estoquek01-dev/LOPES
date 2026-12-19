/* Worker: agenda as rotinas do Tecnicon (America/Sao_Paulo, seg–sex).
   Uso: npm run worker            → agenda
        npm run worker -- lancar  → roda uma rotina agora e sai */
import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';
import { AGENDA, type NomeRotina } from './agenda';
import { executarRotina, recuperarOrfas, semSegredos } from './execucao';
import { rodar } from './rotinas';
import { criarTecnicon, politicaTecnicon } from './tecnicon/fabrica';

const prisma = new PrismaClient();
let pol: ReturnType<typeof politicaTecnicon>;
try { pol = politicaTecnicon(); } catch (e) {
  console.error(`[worker] ${semSegredos(e instanceof Error ? e.message : String(e))}`);
  process.exit(1);
}
const modo = pol.modo === 'real' ? `real${pol.escrita ? ' (com escrita)' : ' (somente leitura: lançar/fechar não gravam)'}` : 'simulado';

async function uma(nome: NomeRotina) {
  await executarRotina(prisma, nome, async () => {
    const tec = await criarTecnicon(pol);
    try { return await rodar(nome, tec, prisma, new Date(), { escrita: pol.escrita }); } finally { await tec.encerrar(); }
  });
  const ult = await prisma.execucaoRotina.findFirst({ where: { rotina: nome }, orderBy: { id: 'desc' } });
  console.log(`[worker] ${nome}: ${ult?.status} — ${ult?.resumo}`);
}

const arg = process.argv[2] as NomeRotina | undefined;
if (arg) {
  if (!AGENDA.some((a) => a.rotina === arg)) { console.error(`Rotina desconhecida: ${semSegredos(arg)}`); process.exit(1); }
  console.log(`[worker] Tecnicon ${modo}`);
  await uma(arg);
  await prisma.$disconnect();
} else {
  // só o agendador recupera órfãs: uma rodada avulsa (`run --rm worker ... estoque`) não pode derrubar a execução do agendador
  const orfas = await recuperarOrfas(prisma);
  if (orfas) console.log(`[worker] ${orfas} execução(ões) interrompida(s) marcada(s) como Erro`);
  console.log(`[worker] Tecnicon ${modo}. Agenda:`);
  const tarefas: { stop: () => unknown }[] = [];
  const correndo = new Set<Promise<unknown>>();
  for (const a of AGENDA) {
    console.log(`  ${a.cron.padEnd(24)} ${a.descricao}`);
    tarefas.push(cron.schedule(a.cron, () => {
      const p = uma(a.rotina).catch((e) => console.error('[worker]', semSegredos(e instanceof Error ? e.message : String(e))));
      correndo.add(p); void p.finally(() => correndo.delete(p));
    }, { timezone: 'America/Sao_Paulo', name: a.rotina }));
  }
  // parada limpa (docker stop/compose up -d): não começa rotina nova, espera a atual até 60 s
  let parando = false;
  const parar = async (sinal: string) => {
    if (parando) return;
    parando = true;
    console.log(`[worker] ${sinal}: encerrando (aguardando a rotina corrente, até 60 s)`);
    for (const t of tarefas) t.stop();
    await Promise.race([Promise.allSettled([...correndo]), new Promise((r) => setTimeout(r, 60_000))]);
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => { void parar('SIGTERM'); });
  process.on('SIGINT', () => { void parar('SIGINT'); });
}
