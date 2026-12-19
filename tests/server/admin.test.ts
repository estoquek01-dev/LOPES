import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/server/db';
import { listarUsuarios, salvarUsuario, resetarSenha, salvarCr, removerCr, listarCr, listarExecucoes } from '@/server/admin';
import { autenticar } from '@/server/auth';
import { baseConsumo, usuario } from './helpers';

describe('admin', () => {
  beforeEach(baseConsumo);

  it('só admin', async () => {
    const j = await usuario('junior.muller');
    await expect(listarUsuarios(j)).rejects.toMatchObject({ status: 403 });
    await expect(salvarCr(j, { grupo: 2, cr: 119 })).rejects.toMatchObject({ status: 403 });
  });

  it('cria e edita usuário; perfis válidos; login único', async () => {
    const a = await usuario('taina.bloss');
    const u = await salvarUsuario(a, { login: 'Cleiton.Rohr', nome: 'CLEITON ROHR', cod: null, perfis: ['comercial'] });
    expect(u).toMatchObject({ login: 'cleiton.rohr', perfis: ['comercial'], ativo: true, senhaHash: null });
    await expect(salvarUsuario(a, { login: 'cleiton.rohr', nome: 'X', perfis: ['comercial'] })).rejects.toThrow('Já existe um usuário com esse login.');
    await expect(salvarUsuario(a, { login: 'novo', nome: 'X', perfis: ['chefe' as never] })).rejects.toThrow('Perfil inválido');
    const ed = await salvarUsuario(a, { id: u.id, login: 'cleiton.rohr', nome: 'CLEITON ROHR', cod: 77, perfis: ['comercial', 'estoque'], ativo: false });
    expect(ed).toMatchObject({ codFuncionario: 77, ativo: false });
    expect((await listarUsuarios(a)).some((x) => x.login === 'cleiton.rohr' && !('senhaHash' in x))).toBe(true);
  });

  it('reset de senha devolve temporária uma vez e força troca', async () => {
    const a = await usuario('taina.bloss'), j = await usuario('jocemar.lima');
    const tmp = await resetarSenha(a, j.id);
    const r = await autenticar('jocemar.lima', tmp);
    expect(r.ok && r.usuario.trocarSenha).toBe(true);
  });

  it('CR por máquina ou grupo, só 95 ou 107–126', async () => {
    const a = await usuario('taina.bloss');
    await prisma.crMaquina.deleteMany(); // o seed já grava os CR sugeridos por máquina
    await salvarCr(a, { maquinaCod: 206, cr: 107 });
    await salvarCr(a, { grupo: 2, cr: 119 });
    await salvarCr(a, { grupo: 2, cr: 115 });
    await expect(salvarCr(a, { grupo: 1, cr: 40 })).rejects.toThrow('CR deve ser 95 ou de 107 a 126.');
    await expect(salvarCr(a, { cr: 107 })).rejects.toThrow('Informe a máquina ou o grupo.');
    await expect(salvarCr(a, { maquinaCod: 99999, cr: 107 })).rejects.toThrow('Máquina 99999 não encontrada.');
    const l = await listarCr(a);
    expect(l.map((x) => [x.maquinaCod, x.grupo, x.cr])).toEqual([[206, null, 107], [null, 2, 115]]);
    await removerCr(a, l[0].id);
    expect(await prisma.crMaquina.count()).toBe(1);
  });

  it('logs das rotinas', async () => {
    const a = await usuario('taina.bloss');
    await prisma.execucaoRotina.create({ data: { rotina: 'lancar', status: 'OK', resumo: 'x' } });
    expect((await listarExecucoes(a))[0]).toMatchObject({ rotina: 'lancar', resumo: 'x' });
  });
});
