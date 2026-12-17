import { Prisma, type Usuario } from '@prisma/client';
import { prisma } from './db';
import { exigirPerfil, HttpErro, type Perfil } from './perm';
import { definirSenhaTemporaria } from './auth';

const PERFIS: Perfil[] = ['estoque', 'consumo', 'comercial', 'admin'];
const semSenha = ({ senhaHash, ...u }: Usuario) => ({ ...u, temSenha: !!senhaHash });

export async function listarUsuarios(admin: Usuario) {
  exigirPerfil(admin, 'admin');
  return (await prisma.usuario.findMany({ orderBy: { login: 'asc' } })).map(semSenha);
}

export async function salvarUsuario(admin: Usuario, d: { id?: number; login: string; nome: string; cod?: number | null; perfis: Perfil[]; confLivre?: boolean; ativo?: boolean }) {
  exigirPerfil(admin, 'admin');
  const login = String(d.login ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(login)) throw new HttpErro(400, 'Login inválido (use nome.sobrenome).');
  if (!String(d.nome ?? '').trim()) throw new HttpErro(400, 'Informe o nome.');
  if (!Array.isArray(d.perfis) || !d.perfis.length || d.perfis.some((p) => !PERFIS.includes(p))) throw new HttpErro(400, 'Perfil inválido.');
  const dados = {
    login, nome: d.nome.trim().toUpperCase(), codFuncionario: d.cod == null || (d.cod as unknown) === '' ? null : Number(d.cod),
    perfis: [...new Set(d.perfis)], confLivre: !!d.confLivre, ativo: d.ativo ?? true,
  };
  try {
    const u = d.id ? await prisma.usuario.update({ where: { id: d.id }, data: dados }) : await prisma.usuario.create({ data: { ...dados, trocarSenha: true } });
    if (!u.ativo) await prisma.sessao.deleteMany({ where: { usuarioId: u.id } });
    return u;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new HttpErro(409, 'Já existe um usuário com esse login.');
    throw e;
  }
}

export async function resetarSenha(admin: Usuario, id: number) {
  exigirPerfil(admin, 'admin');
  return definirSenhaTemporaria(id);
}

export async function listarCr(admin: Usuario) {
  exigirPerfil(admin, 'admin');
  return prisma.crMaquina.findMany({ orderBy: [{ maquinaCod: 'asc' }, { grupo: 'asc' }] });
}

export async function salvarCr(admin: Usuario, d: { maquinaCod?: number | null; grupo?: number | null; cr: number }) {
  exigirPerfil(admin, 'admin');
  const cr = Number(d.cr);
  if (!(cr === 95 || (cr >= 107 && cr <= 126))) throw new HttpErro(400, 'CR deve ser 95 ou de 107 a 126.');
  if (d.maquinaCod) {
    if (!(await prisma.maquina.findUnique({ where: { cod: Number(d.maquinaCod) } }))) throw new HttpErro(400, `Máquina ${d.maquinaCod} não encontrada.`);
    return prisma.crMaquina.upsert({ where: { maquinaCod: Number(d.maquinaCod) }, create: { maquinaCod: Number(d.maquinaCod), cr }, update: { cr } });
  }
  if (d.grupo) return prisma.crMaquina.upsert({ where: { grupo: Number(d.grupo) }, create: { grupo: Number(d.grupo), cr }, update: { cr } });
  throw new HttpErro(400, 'Informe a máquina ou o grupo.');
}

export async function removerCr(admin: Usuario, id: number) {
  exigirPerfil(admin, 'admin');
  await prisma.crMaquina.deleteMany({ where: { id } });
}

export async function listarExecucoes(admin: Usuario) {
  exigirPerfil(admin, 'admin');
  return prisma.execucaoRotina.findMany({ orderBy: { id: 'desc' }, take: 100 });
}
