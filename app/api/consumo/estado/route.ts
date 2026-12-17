import { estadoConsumo } from '@/server/consumo';
import { rota, usuarioAtual } from '@/server/http';
import { agora } from '@/server/relogio';

export const dynamic = 'force-dynamic';
export const GET = rota(async () => estadoConsumo(await usuarioAtual(), agora()));
