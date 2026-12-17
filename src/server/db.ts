import { PrismaClient } from '@prisma/client';

const g = globalThis as unknown as { __k3prisma?: PrismaClient };
export const prisma: PrismaClient = g.__k3prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') g.__k3prisma = prisma;
