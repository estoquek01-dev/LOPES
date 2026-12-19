import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { Usuario } from '@prisma/client';
import { usuarioDaSessao } from './auth';
import { HttpErro } from './perm';

export const COOKIE = 'k3s';

export async function usuarioAtual(opts: { permitirTrocaPendente?: boolean } = {}): Promise<Usuario> {
  const sid = (await cookies()).get(COOKIE)?.value;
  const u = await usuarioDaSessao(sid);
  if (!u) throw new HttpErro(401, 'Faça login para continuar.');
  if (u.trocarSenha && !opts.permitirTrocaPendente) throw new HttpErro(428, 'Troque sua senha para continuar.');
  return u;
}

export async function gravarCookie(sid: string) {
  (await cookies()).set(COOKIE, sid, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 30 * 24 * 3600 });
}
export async function apagarCookie() {
  (await cookies()).delete(COOKIE);
}

/** Envolve um handler: erros HttpErro viram JSON {erro} com o status; o resto vira 500 sem detalhes. */
export function rota<A extends unknown[]>(fn: (...a: A) => Promise<unknown>) {
  return async (...a: A) => {
    try {
      const r = await fn(...a);
      return r instanceof Response ? r : NextResponse.json(r ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpErro) return NextResponse.json({ erro: e.message }, { status: e.status });
      console.error('[api]', e instanceof Error ? e.message : e);
      return NextResponse.json({ erro: 'Erro interno. Tente novamente.' }, { status: 500 });
    }
  };
}

export async function corpo<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new HttpErro(400, 'Requisição inválida.'); }
}

/** Dados do usuário que o front pode ver. */
export const publico = (u: Usuario) => ({ login: u.login, nome: u.nome, cod: u.codFuncionario, perfis: u.perfis, confLivre: u.confLivre, trocarSenha: u.trocarSenha });
