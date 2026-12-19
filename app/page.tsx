import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { usuarioDaSessao } from '@/server/auth';
import { COOKIE } from '@/server/http';

export const dynamic = 'force-dynamic';

export default async function Inicio() {
  const u = await usuarioDaSessao((await cookies()).get(COOKIE)?.value);
  if (!u) redirect('/login');
  if (u.trocarSenha) redirect('/login');
  if (u.perfis.includes('estoque') || u.perfis.includes('consumo')) redirect('/consumo');
  if (u.perfis.includes('comercial')) redirect('/dashboard');
  if (u.perfis.includes('admin')) redirect('/admin');
  redirect('/login');
}
