import { estadoConsumo } from '@/server/consumo';
import { rota, usuarioAtual } from '@/server/http';

export const dynamic = 'force-dynamic';
export const GET = rota(async () => estadoConsumo(await usuarioAtual()));
