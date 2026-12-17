'use client';

export class ApiErro extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}

/** fetch JSON da API do app; 401 → login, 428 → troca de senha. */
export async function api<T = unknown>(url: string, body?: unknown, opts: { semRedirecionar?: boolean } = {}): Promise<T> {
  const r = await fetch(url, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (!opts.semRedirecionar && (r.status === 401 || r.status === 428)) {
      const destino = location.pathname.startsWith('/dashboard') ? '/dashboard/login' : '/login';
      if (location.pathname !== destino) location.href = destino;
    }
    throw new ApiErro(r.status, j.erro || 'Erro ao falar com o servidor.');
  }
  return j as T;
}
