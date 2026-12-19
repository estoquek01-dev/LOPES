import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Usuario } from '@prisma/client';
import { prisma } from './db';

const INATIVIDADE_MS = 12 * 3600e3;
const MSG_LOGIN = 'Usuário ou senha inválidos.';
// hash de uma senha aleatória: compara mesmo sem usuário, para não revelar quem existe pelo tempo de resposta
const HASH_FALSO = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);

export const hashSenha = (s: string) => bcrypt.hash(s, 12);

export async function autenticar(login: string, senha: string): Promise<{ ok: true; usuario: Usuario } | { ok: false; msg: string }> {
  const u = await prisma.usuario.findUnique({ where: { login: String(login ?? '').trim().toLowerCase() } });
  const ok = await bcrypt.compare(String(senha ?? ''), u?.senhaHash ?? HASH_FALSO);
  if (!u || !u.ativo || !u.senhaHash || !ok) return { ok: false, msg: MSG_LOGIN };
  await prisma.usuario.update({ where: { id: u.id }, data: { ultimoLogin: new Date() } });
  return { ok: true, usuario: u };
}

export async function criarSessao(usuarioId: number): Promise<string> {
  const id = crypto.randomBytes(32).toString('base64url');
  await prisma.sessao.create({ data: { id, usuarioId } });
  return id;
}

/** Devolve o usuário da sessão e renova a validade; expira após 12 h sem uso. */
export async function usuarioDaSessao(id: string | undefined | null, agora: Date = new Date()): Promise<Usuario | null> {
  if (!id) return null;
  const s = await prisma.sessao.findUnique({ where: { id }, include: { usuario: true } });
  if (!s) return null;
  if (agora.getTime() - s.ultimoUso.getTime() > INATIVIDADE_MS || !s.usuario.ativo) {
    await prisma.sessao.deleteMany({ where: { id } });
    return null;
  }
  await prisma.sessao.update({ where: { id }, data: { ultimoUso: agora } });
  return s.usuario;
}

export async function encerrarSessao(id: string | undefined | null) {
  if (id) await prisma.sessao.deleteMany({ where: { id } });
}

export async function trocarSenha(usuarioId: number, atual: string, nova: string): Promise<{ ok: true } | { ok: false; msg: string }> {
  const u = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
  if (!u.senhaHash || !(await bcrypt.compare(String(atual ?? ''), u.senhaHash))) return { ok: false, msg: 'Senha atual incorreta.' };
  if (String(nova ?? '').length < 8) return { ok: false, msg: 'A nova senha precisa ter pelo menos 8 caracteres.' };
  if (nova === atual) return { ok: false, msg: 'A nova senha precisa ser diferente da atual.' };
  await prisma.usuario.update({ where: { id: u.id }, data: { senhaHash: await hashSenha(nova), trocarSenha: false } });
  return { ok: true };
}

/** Reset pelo admin: devolve a senha temporária (mostrar uma vez; nunca gravar em log). */
export async function definirSenhaTemporaria(usuarioId: number): Promise<string> {
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
  const tmp = Array.from({ length: 12 }, () => alfabeto[crypto.randomInt(alfabeto.length)]).join('');
  await prisma.usuario.update({ where: { id: usuarioId }, data: { senhaHash: await hashSenha(tmp), trocarSenha: true } });
  await prisma.sessao.deleteMany({ where: { usuarioId } });
  return tmp;
}
