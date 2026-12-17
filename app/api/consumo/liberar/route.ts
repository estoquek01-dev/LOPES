import { liberarBaixas } from '@/server/consumo';
import { corpo, rota, usuarioAtual } from '@/server/http';

export const POST = rota(async (req: Request) => {
  const u = await usuarioAtual();
  const b = await corpo<{ token: string }>(req);
  return liberarBaixas(u, String(b.token ?? ''));
});
