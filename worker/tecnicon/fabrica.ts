import type { TecniconAdapter } from './adapter';
import { MockTecnicon } from './mock';

export interface PoliticaTecnicon { modo: 'simulado' | 'real'; escrita: boolean }

type Env = Record<string, string | undefined>;

/**
 * Decide o modo a partir do ambiente.
 * - Simulado (padrão) só fora de produção: em produção ele gravaria NF e OS falsas no banco real.
 * - Real: lançar/fechar só rodam com TECNICON_ALLOW_WRITES=true; sem isso as rotinas de escrita
 *   nem começam e os pedidos ficam Aguardando.
 */
export function politicaTecnicon(env: Env = process.env): PoliticaTecnicon {
  if (env.TECNICON_MODE === 'real') return { modo: 'real', escrita: env.TECNICON_ALLOW_WRITES === 'true' };
  if (env.NODE_ENV === 'production') {
    throw new Error('Em produção use TECNICON_MODE=real (com TECNICON_ALLOW_WRITES=false até validar). O Tecnicon simulado só serve para desenvolvimento.');
  }
  return { modo: 'simulado', escrita: true };
}

export async function criarTecnicon(pol: PoliticaTecnicon = politicaTecnicon()): Promise<TecniconAdapter> {
  if (pol.modo === 'simulado') return new MockTecnicon();
  const { PlaywrightTecnicon } = await import('./playwright');
  return new PlaywrightTecnicon({
    url: process.env.TECNICON_URL ?? 'https://tecnicon.k3locacoes.com.br/Tecnicon/Portal',
    usuario: process.env.TECNICON_USUARIO ?? '',
    senha: process.env.TECNICON_SENHA ?? '',
    permitirEscrita: pol.escrita,
  });
}
