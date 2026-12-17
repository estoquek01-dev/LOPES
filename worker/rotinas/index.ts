import type { PrismaClient } from '@prisma/client';
import type { TecniconAdapter } from '../tecnicon/adapter';
import { agoraSP } from '../../src/lib/time';
import { verificarEstoque } from './estoque';
import { lancarFila } from './lancar';
import { fecharConferidas } from './fechar';
import { atualizarDashboard } from './dashboard';
import type { NomeRotina } from '../agenda';

/** Rotinas que escrevem no Tecnicon (precisam de TECNICON_ALLOW_WRITES=true no modo real). */
export const ESCREVEM: NomeRotina[] = ['lancar', 'fechar'];

export function rodar(nome: NomeRotina, tec: TecniconAdapter, prisma: PrismaClient, agora = new Date()) {
  switch (nome) {
    case 'estoque': return verificarEstoque(tec, prisma, agora);
    case 'lancar': return lancarFila(tec, prisma, agora, { rodadaFinal: agoraSP(agora).h >= 18 });
    case 'fechar': return fecharConferidas(tec, prisma, agora);
    case 'dashboard': return atualizarDashboard(tec, prisma, agora);
  }
}
