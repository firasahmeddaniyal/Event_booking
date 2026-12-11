import type { PrismaClient } from '@prisma/client';
import { createPrismaClient } from '../../src/repositories/prismaClient.js';

let testPrisma: PrismaClient | null = null;

export function getTestPrisma(): PrismaClient {
  if (!testPrisma) {
    testPrisma = createPrismaClient(process.env.DATABASE_URL ?? 'file:./test.db');
  }
  return testPrisma;
}

export async function resetDatabase(): Promise<void> {
  const prisma = getTestPrisma();
  await prisma.booking.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}
