import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { seedBase } from '../prisma/seed-lib';
import { SENHA_TESTE } from './dados';

export default async function globalSetup() {
  const prisma = new PrismaClient();
  const tabelas = await prisma.$queryRawUnsafe<{ tablename: string }[]>(`SELECT tablename FROM pg_tables WHERE schemaname='public'`);
  await prisma.$executeRawUnsafe(`TRUNCATE ${tabelas.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await seedBase(prisma, {});
  const hash = await bcrypt.hash(SENHA_TESTE, 4);
  await prisma.usuario.updateMany({ data: { senhaHash: hash, trocarSenha: false } });
  await prisma.usuario.update({ where: { login: 'lucas.uzeika' }, data: { trocarSenha: true } });
  await prisma.osAberta.create({ data: {
    numero: 900, cmaq: 206, maquina: 'PLATAFORMA ELEVATORIA', obs: 'CORRETIVA INTERNA PTA001', valor: 150, data: '16/12/2026', hora: '08:00', tarefa: 'CORRETIVA INTERNA',
    itens: { create: [{ ordem: 1, codigo: 33, produto: 'PEDRA ABRASIVA GRAO 16', qtd: 2, func: 'JULIANO RIBEIRO GRANDO', funcCod: 32 }] },
  } });
  await prisma.nfSaidaMensal.createMany({ data: [
    { mes: '2026-11', faturamento: 700000, diasFaturados: 20, diasNoMes: 30, diasCobertos: 30, extraidoEm: new Date('2026-12-17T10:50:00Z') },
    { mes: '2026-12', faturamento: 325000, diasFaturados: 12, diasNoMes: 31, diasCobertos: 17, extraidoEm: new Date('2026-12-17T10:50:00Z') },
  ] });
  await prisma.$disconnect();
}
