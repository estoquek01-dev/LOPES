import { refConsumo } from '@/server/consumo';
import { rota, usuarioAtual } from '@/server/http';

export const dynamic = 'force-dynamic';
export const GET = rota(async () => refConsumo(await usuarioAtual()));
