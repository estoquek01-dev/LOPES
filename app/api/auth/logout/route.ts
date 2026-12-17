import { cookies } from 'next/headers';
import { encerrarSessao } from '@/server/auth';
import { apagarCookie, COOKIE, rota } from '@/server/http';

export const POST = rota(async () => {
  await encerrarSessao((await cookies()).get(COOKIE)?.value);
  await apagarCookie();
  return { ok: true };
});
