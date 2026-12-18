import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/server/db';
import { seedBase } from '../prisma/seed-lib';
import { resetDb } from './setup-db';

describe('seed', () => {
  beforeEach(resetDb);

  it('cria os 11 usuários do §3.2 com perfis e códigos; só o admin tem senha quando informada', async () => {
    await seedBase(prisma, { adminPassword: 'Senha-Inicial-123' });
    const us = await prisma.usuario.findMany({ orderBy: { login: 'asc' } });
    expect(us).toHaveLength(11);
    const t = us.find((u) => u.login === 'taina.bloss')!;
    expect(t.nome).toBe('TAINÃ BLOSS');
    expect(t.codFuncionario).toBe(567);
    expect(t.perfis.sort()).toEqual(['admin', 'comercial', 'estoque']);
    expect(await bcrypt.compare('Senha-Inicial-123', t.senhaHash!)).toBe(true);
    expect(t.trocarSenha).toBe(true);
    const m = us.find((u) => u.login === 'matheus.escobar')!;
    expect(m.confLivre).toBe(true);
    expect(m.codFuncionario).toBe(41);
    const w = us.find((u) => u.login === 'william.minks')!;
    expect(w.codFuncionario).toBe(38);
    expect(w.perfis).toEqual(['consumo']);
    expect(us.filter((u) => u.login !== 'taina.bloss').every((u) => u.senhaHash === null)).toBe(true);
    expect(us.filter((u) => u.confLivre).map((u) => u.login)).toEqual(['matheus.escobar']);
  });

  it('sem SEED_ADMIN_PASSWORD ninguém tem senha', async () => {
    await seedBase(prisma, {});
    expect(await prisma.usuario.count({ where: { senhaHash: { not: null } } })).toBe(0);
  });

  it('importa ref.json e o CSV da tabela comercial', async () => {
    await seedBase(prisma, {});
    expect(await prisma.maquina.count()).toBe(230);
    expect(await prisma.peca.count()).toBe(440);
    expect(await prisma.funcionario.count()).toBe(49);
    expect(await prisma.capacidadeItem.count()).toBe(112);
    const c = await prisma.capacidadeItem.findUnique({ where: { codEstoque: 70683 } });
    expect(c?.codLocacao).toBeNull();
    const pta = await prisma.maquina.findUnique({ where: { cod: 206 } });
    expect(pta?.abreviatura).toBe('PTA001');
  });

  it('é idempotente e não sobrescreve senha já trocada', async () => {
    await seedBase(prisma, { adminPassword: 'a-primeira-senha' });
    await prisma.usuario.update({ where: { login: 'taina.bloss' }, data: { senhaHash: 'x', trocarSenha: false } });
    await seedBase(prisma, { adminPassword: 'outra' });
    const t = await prisma.usuario.findUniqueOrThrow({ where: { login: 'taina.bloss' } });
    expect(t.senhaHash).toBe('x');
    expect(await prisma.usuario.count()).toBe(11);
  });

  it('grava o CR sugerido por máquina, sem sobrescrever o que o admin mudou e e dá 95 às plataformas genéricas', async () => {
    await seedBase(prisma, {});
    const pta = await prisma.maquina.findFirstOrThrow({ where: { nome: 'PTA001 - ARTIC 16M DIESEL' } });
    expect((await prisma.crMaquina.findUnique({ where: { maquinaCod: pta.cod } }))?.cr).toBe(109);
    await prisma.crMaquina.update({ where: { maquinaCod: pta.cod }, data: { cr: 95 } });
    await seedBase(prisma, {});
    expect((await prisma.crMaquina.findUnique({ where: { maquinaCod: pta.cod } }))?.cr).toBe(95);
    const duvida = await prisma.maquina.findFirstOrThrow({ where: { nome: 'PLATAFORMA ELEVATORIA' } });
    expect((await prisma.crMaquina.findUnique({ where: { maquinaCod: duvida.cod } }))?.cr).toBe(95);
  });
});
