import { enviarCarrinho } from '@/server/consumo';
import { corpo, rota, usuarioAtual } from '@/server/http';
import type { ItemCarrinho } from '@/lib/consumo/tipos';

export const POST = rota(async (req: Request) => {
  const u = await usuarioAtual();
  const b = await corpo<{ itens?: ItemCarrinho[] }>(req);
  return enviarCarrinho(u, b.itens ?? []);
});
