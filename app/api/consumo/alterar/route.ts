import { alterarPedido } from '@/server/consumo';
import { corpo, rota, usuarioAtual } from '@/server/http';
import { agora } from '@/server/relogio';

export const POST = rota(async (req: Request) => {
  const u = await usuarioAtual();
  const b = await corpo<{ id: string; qtdNova: number; motivo: string; obs?: string }>(req);
  return alterarPedido(u, String(b.id ?? ''), b, agora());
});
