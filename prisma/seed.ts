import { PrismaClient } from '@prisma/client';
import { seedBase } from './seed-lib';

const prisma = new PrismaClient();
const cr = await seedBase(prisma, { adminPassword: process.env.SEED_ADMIN_PASSWORD || undefined });
console.log('Seed concluído.');
console.log(`CR: ${cr.comCr} máquinas com CR, ${cr.duvidas.length} dúvidas sem CR (veja npm run cr:sugestao)`);
await prisma.$disconnect();
