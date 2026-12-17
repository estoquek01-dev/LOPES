import crypto from 'node:crypto';
import type { Usuario } from '@prisma/client';
import { prisma } from './db';
import { exigirPerfil } from './perm';

const MSG = 'Token inválido para este usuário. Solicite o token correto ao responsável.';
const MAX_ERROS = 5;
const BLOQUEIO_MS = 10 * 60e3;

const novoToken = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

export const tokenDoDia = (dia: string) => prisma.token.findUnique({ where: { dia } });

async function garantir(admin: Usuario, dia: string) {
  const t = await tokenDoDia(dia);
  return t ?? prisma.token.create({ data: { dia, token: novoToken(), geradoPor: admin.login } });
}

export async function gerarTokenDia(admin: Usuario, dia: string): Promise<string> {
  exigirPerfil(admin, 'admin');
  const token = novoToken();
  await prisma.token.upsert({ where: { dia }, create: { dia, token, geradoPor: admin.login }, update: { token, geradoPor: admin.login, geradoEm: new Date() } });
  return token;
}

export async function gerarTokenUsuario(admin: Usuario, dia: string, cod: number): Promise<string> {
  exigirPerfil(admin, 'admin');
  const t = await garantir(admin, dia);
  const token = novoToken();
  const por = { ...(t.porUsuario as Record<string, string>), [String(cod)]: token };
  await prisma.token.update({ where: { dia }, data: { porUsuario: por } });
  return token;
}

export async function setLiberarAgora(admin: Usuario, dia: string, valor: boolean) {
  exigirPerfil(admin, 'admin');
  await garantir(admin, dia);
  await prisma.token.update({ where: { dia }, data: { liberarAgora: valor } });
}

/** Valida no servidor o token de quem está conferindo (geral do dia ou pessoal). */
export async function validarToken(u: Usuario, dia: string, token: string, agora: Date = new Date()): Promise<{ ok: true; tipo: 'geral' | 'pessoal' } | { ok: false; msg: string }> {
  const bl = await prisma.tokenBloqueio.findUnique({ where: { usuarioId: u.id } });
  if (bl?.bloqueadoAte && bl.bloqueadoAte > agora) {
    const min = Math.max(1, Math.ceil((bl.bloqueadoAte.getTime() - agora.getTime()) / 60e3));
    return { ok: false, msg: `Muitas tentativas com token errado. Tente de novo em ${min} min.` };
  }
  const t = await tokenDoDia(dia);
  const tk = String(token ?? '').trim();
  let tipo: 'geral' | 'pessoal' | null = null;
  if (t && /^\d{6}$/.test(tk)) {
    const pessoal = u.codFuncionario != null ? (t.porUsuario as Record<string, string>)[String(u.codFuncionario)] : undefined;
    if (tk === t.token) tipo = 'geral';
    else if (pessoal && tk === pessoal) tipo = 'pessoal';
  }
  if (tipo) {
    await prisma.tokenBloqueio.upsert({ where: { usuarioId: u.id }, create: { usuarioId: u.id }, update: { erros: 0, bloqueadoAte: null } });
    return { ok: true, tipo };
  }
  const erros = (bl?.erros ?? 0) + 1;
  const bloquear = erros >= MAX_ERROS;
  await prisma.tokenBloqueio.upsert({
    where: { usuarioId: u.id },
    create: { usuarioId: u.id, erros: bloquear ? 0 : erros, bloqueadoAte: bloquear ? new Date(agora.getTime() + BLOQUEIO_MS) : null },
    update: { erros: bloquear ? 0 : erros, bloqueadoAte: bloquear ? new Date(agora.getTime() + BLOQUEIO_MS) : null },
  });
  return { ok: false, msg: MSG };
}
