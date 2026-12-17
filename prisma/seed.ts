import { PrismaClient } from '@prisma/client';
import { seedBase } from './seed-lib';

const prisma = new PrismaClient();
await seedBase(prisma, { adminPassword: process.env.SEED_ADMIN_PASSWORD || undefined });
console.log('Seed concluído.');
await prisma.$disconnect();
