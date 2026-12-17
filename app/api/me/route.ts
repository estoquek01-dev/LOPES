import { publico, rota, usuarioAtual } from '@/server/http';

export const GET = rota(async () => ({ usuario: publico(await usuarioAtual({ permitirTrocaPendente: true })) }));
