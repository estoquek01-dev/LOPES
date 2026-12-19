import { alternarConferencia } from '@/server/consumo';
import { corpo, rota, usuarioAtual } from '@/server/http';
import { agora } from '@/server/relogio';

export const POST = rota(async (req: Request) => {
  const u = await usuarioAtual();
  const b = await corpo<{ chave: string; token: string }>(req);
  return alternarConferencia(u, String(b.chave ?? ''), String(b.token ?? ''), agora());
});
