import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { autenticar, criarSessao, usuarioDaSessao, encerrarSessao, trocarSenha, definirSenhaTemporaria } from '@/server/auth';
import { exigirPerfil, HttpErro } from '@/server/perm';
import { resetDb } from '../setup-db';
import { seedBase } from '../../prisma/seed-lib';

describe('autenticação', () => {
  beforeEach(async () => {
    await resetDb();
    await seedBase(prisma, { adminPassword: 'senha-do-admin-1' });
  });

  it('login com senha certa; errada ou usuário sem senha → mensagem genérica', async () => {
    const ok = await autenticar('Taina.Bloss ', 'senha-do-admin-1');
    expect(ok.ok).toBe(true);
    expect(await autenticar('taina.bloss', 'errada')).toEqual({ ok: false, msg: 'Usuário ou senha inválidos.' });
    expect(await autenticar('junior.muller', '')).toEqual({ ok: false, msg: 'Usuário ou senha inválidos.' });
    expect(await autenticar('ninguem', 'x')).toEqual({ ok: false, msg: 'Usuário ou senha inválidos.' });
  });

  it('usuário inativo não entra e perde a sessão', async () => {
    const r = await autenticar('taina.bloss', 'senha-do-admin-1');
    if (!r.ok) throw new Error();
    const sid = await criarSessao(r.usuario.id);
    await prisma.usuario.update({ where: { id: r.usuario.id }, data: { ativo: false } });
    expect((await autenticar('taina.bloss', 'senha-do-admin-1')).ok).toBe(false);
    expect(await usuarioDaSessao(sid)).toBeNull();
  });

  it('sessão expira após 12 h sem uso e é renovada a cada uso', async () => {
    const u = await prisma.usuario.findUniqueOrThrow({ where: { login: 'taina.bloss' } });
    const sid = await criarSessao(u.id);
    const t0 = Date.now();
    expect((await usuarioDaSessao(sid, new Date(t0 + 11 * 3600e3)))?.login).toBe('taina.bloss');
    expect((await usuarioDaSessao(sid, new Date(t0 + 22 * 3600e3)))?.login).toBe('taina.bloss');
    expect(await usuarioDaSessao(sid, new Date(t0 + 35 * 3600e3))).toBeNull();
    expect(await prisma.sessao.count()).toBe(0);
  });

  it('sair encerra a sessão', async () => {
    const u = await prisma.usuario.findUniqueOrThrow({ where: { login: 'taina.bloss' } });
    const sid = await criarSessao(u.id);
    await encerrarSessao(sid);
    expect(await usuarioDaSessao(sid)).toBeNull();
  });

  it('troca de senha exige a atual e mínimo de 8 caracteres; limpa a troca obrigatória', async () => {
    const u = await prisma.usuario.findUniqueOrThrow({ where: { login: 'taina.bloss' } });
    expect(await trocarSenha(u.id, 'errada', 'nova-senha-1')).toEqual({ ok: false, msg: 'Senha atual incorreta.' });
    expect(await trocarSenha(u.id, 'senha-do-admin-1', 'curta')).toEqual({ ok: false, msg: 'A nova senha precisa ter pelo menos 8 caracteres.' });
    expect(await trocarSenha(u.id, 'senha-do-admin-1', 'senha-do-admin-1')).toEqual({ ok: false, msg: 'A nova senha precisa ser diferente da atual.' });
    expect(await trocarSenha(u.id, 'senha-do-admin-1', 'nova-senha-1')).toEqual({ ok: true });
    const d = await prisma.usuario.findUniqueOrThrow({ where: { id: u.id } });
    expect(d.trocarSenha).toBe(false);
    expect((await autenticar('taina.bloss', 'nova-senha-1')).ok).toBe(true);
  });

  it('senha temporária (reset pelo admin) tem 10+ caracteres e força troca', async () => {
    const u = await prisma.usuario.findUniqueOrThrow({ where: { login: 'jocemar.lima' } });
    const tmp = await definirSenhaTemporaria(u.id);
    expect(tmp.length).toBeGreaterThanOrEqual(10);
    const r = await autenticar('jocemar.lima', tmp);
    expect(r.ok && r.usuario.trocarSenha).toBe(true);
  });

  it('exigirPerfil lança 403 sem o perfil', () => {
    const u = { perfis: ['consumo'] } as { perfis: string[] };
    expect(() => exigirPerfil(u, 'estoque')).toThrow(HttpErro);
    expect(() => exigirPerfil(u, 'estoque', 'consumo')).not.toThrow();
    expect(() => exigirPerfil(null, 'consumo')).toThrow('Faça login para continuar.');
  });
});
