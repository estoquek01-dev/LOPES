import { dadosDashboard } from '@/server/dashboard';
import { rota, usuarioAtual } from '@/server/http';
import { agora } from '@/server/relogio';

export const dynamic = 'force-dynamic';
export const GET = rota(async (req: Request) => {
  const u = await usuarioAtual();
  const s = new URL(req.url).searchParams;
  return dadosDashboard(u, { ini: s.get('ini'), fim: s.get('fim') }, agora());
});
