import type { PrismaClient } from '@prisma/client';
import type { TecniconAdapter } from '../tecnicon/adapter';
import { agoraSP } from '../../src/lib/time';
import { verificarEstoque } from './estoque';
import { lancarFila } from './lancar';
import { fecharConferidas } from './fechar';
import { atualizarDashboard } from './dashboard';
import { regravarOsAbertas } from './os-abertas';
import type { NomeRotina } from '../agenda';

/** Rotinas que escrevem no Tecnicon (precisam de TECNICON_ALLOW_WRITES=true no modo real). */
export const ESCREVEM: NomeRotina[] = ['lancar', 'fechar'];

const DESLIGADA = 'Escrita no Tecnicon desligada (TECNICON_ALLOW_WRITES=false)';

export async function rodar(nome: NomeRotina, tec: TecniconAdapter, prisma: PrismaClient, agora = new Date(), opts: { escrita: boolean } = { escrita: true }) {
  if (ESCREVEM.includes(nome) && !opts.escrita) {
    if (nome === 'lancar') {
      // pedidos ficam Aguardando; só a leitura das OS abertas é feita
      const reg = await regravarOsAbertas(tec, prisma, agora);
      return { resumo: `${DESLIGADA}: pedidos continuam Aguardando. ${reg.total} OS abertas regravadas.${reg.avisos.length ? ' ' + reg.avisos.join(' ') : ''}`, detalhes: { escrita: false, osAbertas: reg.total } };
    }
    return { resumo: `${DESLIGADA}: nada foi fechado.`, detalhes: { escrita: false } };
  }
  switch (nome) {
    case 'estoque': return verificarEstoque(tec, prisma, agora);
    case 'lancar': return lancarFila(tec, prisma, agora, { rodadaFinal: agoraSP(agora).h >= 18 });
    case 'fechar': return fecharConferidas(tec, prisma, agora);
    case 'dashboard': return atualizarDashboard(tec, prisma, agora);
  }
}
