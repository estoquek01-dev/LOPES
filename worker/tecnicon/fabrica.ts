import type { TecniconAdapter } from './adapter';
import { MockTecnicon } from './mock';

/**
 * Mock por padrão. TECNICON_MODE=real usa a automação de navegador; mesmo assim, lançamentos e
 * fechamentos só acontecem com TECNICON_ALLOW_WRITES=true (a checagem fica no próprio adapter).
 */
export async function criarTecnicon(): Promise<TecniconAdapter> {
  if (process.env.TECNICON_MODE !== 'real') return new MockTecnicon();
  const { PlaywrightTecnicon } = await import('./playwright');
  return new PlaywrightTecnicon({
    url: process.env.TECNICON_URL ?? 'https://tecnicon.k3locacoes.com.br/Tecnicon/Portal',
    usuario: process.env.TECNICON_USUARIO ?? '',
    senha: process.env.TECNICON_SENHA ?? '',
    permitirEscrita: process.env.TECNICON_ALLOW_WRITES === 'true',
  });
}
