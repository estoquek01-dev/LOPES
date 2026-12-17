export type Perfil = 'estoque' | 'consumo' | 'comercial' | 'admin';

export class HttpErro extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}

export function exigirPerfil<U extends { perfis: string[] }>(u: U | null | undefined, ...perfis: Perfil[]): U {
  if (!u) throw new HttpErro(401, 'Faça login para continuar.');
  if (!perfis.some((p) => u.perfis.includes(p))) throw new HttpErro(403, 'Seu usuário não tem acesso a esta função.');
  return u;
}

export const tem = (u: { perfis: string[] } | null | undefined, p: Perfil) => !!u && u.perfis.includes(p);
