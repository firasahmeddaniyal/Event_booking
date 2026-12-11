import { loadEnv } from '../src/config/env.js';
import { configureSqlitePragmas, createPrismaClient } from '../src/repositories/prismaClient.js';
import { seedDatabase } from '../src/services/seedService.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);
  try {
    await configureSqlitePragmas(prisma);
    await seedDatabase(prisma, env);
    console.log(`Seeded admin (${env.ADMIN_EMAIL}), demo user (demo@eventpass.dev), and 16 events.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
