import { prisma } from '@/server/db';
import { seedBase } from '../../prisma/seed-lib';
import { resetDb } from '../setup-db';

export const sp = (hhmm: string, dia = '2026-12-17') => new Date(`${dia}T${hhmm}:00-03:00`);
export const usuario = (login: string) => prisma.usuario.findUniqueOrThrow({ where: { login } });

/** Base mínima: seed + peças controladas + uma OS aberta (OS 900, máquina 206) com 2 itens. */
export async function baseConsumo() {
  await resetDb();
  await seedBase(prisma, {});
  await prisma.peca.deleteMany();
  await prisma.peca.createMany({ data: [
    { cod: 85397, referencia: 'R1', descricao: 'FILTRO DE AR', saldo: 10, unidade: 'UN' },
    { cod: 11, referencia: '', descricao: 'GRAXA', saldo: 5, unidade: 'KG' },
    { cod: 22, referencia: '', descricao: 'LUVA', saldo: 1, unidade: 'PR' },
  ] });
  await prisma.osAberta.create({ data: {
    numero: 900, cmaq: 206, maquina: 'PLATAFORMA ELEVATORIA', obs: 'CORRETIVA INTERNA PTA001', valor: 150,
    itens: { create: [
      { ordem: 1, codigo: 85397, produto: 'FILTRO DE AR', qtd: 2, func: 'JULIANO RIBEIRO GRANDO', funcCod: 32 },
      { ordem: 2, codigo: 11, produto: 'GRAXA', qtd: 1, func: 'JULIANO RIBEIRO GRANDO', funcCod: 32 },
    ] },
  } });
}
