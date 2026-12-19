import { autenticar, criarSessao } from '@/server/auth';
import { corpo, gravarCookie, publico, rota } from '@/server/http';
import { HttpErro } from '@/server/perm';

export const POST = rota(async (req: Request) => {
  const b = await corpo<{ login?: string; senha?: string }>(req);
  const r = await autenticar(b.login ?? '', b.senha ?? '');
  if (!r.ok) throw new HttpErro(401, r.msg);
  await gravarCookie(await criarSessao(r.usuario.id));
  return { usuario: publico(r.usuario) };
});
