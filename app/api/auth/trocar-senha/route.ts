import { trocarSenha } from '@/server/auth';
import { corpo, rota, usuarioAtual } from '@/server/http';
import { HttpErro } from '@/server/perm';

export const POST = rota(async (req: Request) => {
  const u = await usuarioAtual({ permitirTrocaPendente: true });
  const b = await corpo<{ atual?: string; nova?: string }>(req);
  const r = await trocarSenha(u.id, b.atual ?? '', b.nova ?? '');
  if (!r.ok) throw new HttpErro(400, r.msg);
  return { ok: true };
});
