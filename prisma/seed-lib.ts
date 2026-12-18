import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { sugerirCr } from '../src/lib/consumo/cr-regras';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

/** Usuários do SPEC §3.2. Cleiton Rohr e Marcos Santos ficam de fora até confirmação (§11). */
export const USUARIOS_INICIAIS = [
  { login: 'taina.bloss', nome: 'TAINÃ BLOSS', cod: 567, perfis: ['estoque', 'comercial', 'admin'] },
  { login: 'junior.muller', nome: 'JUNIOR AUGUSTO MULLER', cod: 390, perfis: ['estoque', 'comercial'] },
  { login: 'matheus.escobar', nome: 'MATHEUS ESCOBAR DA SILVA SOARES', cod: 41, perfis: ['estoque', 'comercial'], confLivre: true },
  { login: 'gustavo.escher', nome: 'GUSTAVO ARIEL ESCHER', cod: 16, perfis: ['estoque', 'comercial'] },
  { login: 'gustavo.santos', nome: 'GUSTAVO CARVALHO DOS SANTOS', cod: 406, perfis: ['consumo'] },
  { login: 'juliano.grando', nome: 'JULIANO RIBEIRO GRANDO', cod: 32, perfis: ['consumo'] },
  { login: 'jocemar.lima', nome: 'JOCEMAR DE LIMA', cod: 35, perfis: ['consumo'] },
  { login: 'yasir.rivas', nome: 'YASIR OGUN CARRENO RIVAS', cod: 52, perfis: ['consumo'] },
  { login: 'lucas.uzeika', nome: 'LUCAS FISCHER UZEIKA', cod: 307, perfis: ['consumo'] },
  // §11: William assumido como CRISTIAN WILLIAM MINKS (cód. 38) — confirmar.
  { login: 'william.minks', nome: 'CRISTIAN WILLIAM MINKS', cod: 38, perfis: ['consumo'] },
  { login: 'marlon.goncalves', nome: 'MARLON JEAN GONÇALVES', cod: 34, perfis: ['consumo'] },
] as const;

type Ref = {
  maquinas: [number, string, string, number, number][];
  pecas: [number, string, string, number, string][];
  funcionarios: [number, string, string][];
};

export function lerRef(): Ref {
  return JSON.parse(fs.readFileSync(path.join(RAIZ, 'referencia/consumo-pecas/dados/ref.json'), 'utf8'));
}

export function lerTabelaComercial() {
  const txt = fs.readFileSync(path.join(RAIZ, 'referencia/dashboard-comercial/dados/itens_locacao_valor_mensal.csv'), 'utf8');
  const [, ...linhas] = txt.trim().split(/\r?\n/);
  return linhas.map((l) => {
    const [codEstoque, codLocacao, item, categoriaTabela, subgrupoCod, subgrupo, valorMensal] = l.split(';');
    return {
      codEstoque: Number(codEstoque),
      codLocacao: codLocacao ? Number(codLocacao) : null,
      item, categoriaTabela, subgrupoCod: Number(subgrupoCod), subgrupo,
      valorMensal: Number(valorMensal),
    };
  });
}

/** Grava o CR sugerido só para máquinas sem registro por maquinaCod. Hoje toda máquina recebe CR; o tipo ainda suporta dúvidas (sem CR), mas nenhuma regra as produz. */
export async function seedCr(prisma: PrismaClient) {
  const existentes = new Set((await prisma.crMaquina.findMany({ where: { maquinaCod: { not: null } }, select: { maquinaCod: true } })).map((c) => c.maquinaCod));
  const novos: { maquinaCod: number; cr: number }[] = [];
  const duvidas: { cod: number; nome: string; motivo: string }[] = [];
  for (const [cod, nome, , grupo] of lerRef().maquinas) {
    const s = sugerirCr(nome, grupo);
    if (s.cr == null) { duvidas.push({ cod, nome, motivo: s.duvida }); continue; }
    if (!existentes.has(cod)) novos.push({ maquinaCod: cod, cr: s.cr });
  }
  if (novos.length) await prisma.crMaquina.createMany({ data: novos });
  const comCr = await prisma.crMaquina.count({ where: { maquinaCod: { not: null } } });
  return { gravados: novos.length, comCr, duvidas };
}

export async function seedBase(prisma: PrismaClient, opts: { adminPassword?: string }) {
  for (const u of USUARIOS_INICIAIS) {
    const existe = await prisma.usuario.findUnique({ where: { login: u.login } });
    const dados = { nome: u.nome, codFuncionario: u.cod, perfis: [...u.perfis], confLivre: 'confLivre' in u ? u.confLivre : false };
    if (existe) {
      await prisma.usuario.update({ where: { login: u.login }, data: dados });
      continue;
    }
    const senhaHash = (u.perfis as readonly string[]).includes('admin') && opts.adminPassword ? await bcrypt.hash(opts.adminPassword, 12) : null;
    await prisma.usuario.create({ data: { login: u.login, ...dados, senhaHash, trocarSenha: true } });
  }

  const ref = lerRef();
  await prisma.$transaction([
    ...ref.funcionarios.map(([cod, nome, setor]) =>
      prisma.funcionario.upsert({ where: { cod }, create: { cod, nome, setor }, update: { nome, setor } })),
    ...ref.maquinas.map(([cod, nome, abreviatura, grupo]) =>
      prisma.maquina.upsert({ where: { cod }, create: { cod, nome, abreviatura, grupo, ativo: true }, update: { nome, abreviatura, grupo } })),
  ]);
  if ((await prisma.peca.count()) === 0) {
    await prisma.peca.createMany({
      data: ref.pecas.map(([cod, referencia, descricao, saldo, unidade]) => ({ cod, referencia, descricao, saldo, unidade })),
    });
  }
  for (const c of lerTabelaComercial()) {
    await prisma.capacidadeItem.upsert({
      where: { codEstoque: c.codEstoque },
      create: c,
      update: { codLocacao: c.codLocacao, item: c.item, categoriaTabela: c.categoriaTabela, subgrupoCod: c.subgrupoCod, subgrupo: c.subgrupo, valorMensal: c.valorMensal },
    });
  }
  await prisma.estadoSync.upsert({ where: { id: 'estado' }, create: { id: 'estado' }, update: {} });
  return seedCr(prisma);
}
