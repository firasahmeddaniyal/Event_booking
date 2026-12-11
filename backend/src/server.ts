import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { configureSqlitePragmas, createPrismaClient } from './repositories/prismaClient.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);
  await configureSqlitePragmas(prisma);

  const app = createApp({ env, prisma });
  const server = app.listen(env.PORT, () => {
    console.log(`EventPass API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      void prisma.$disconnect().finally(() => {
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
