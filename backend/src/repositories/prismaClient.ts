import { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../domain/errors.js';

/**
 * Appends SQLite connection_limit=1 to file: URLs when omitted so Prisma serializes
 * write transactions cleanly in-process without SQLite pool lock timeouts (P1008).
 */
export function normalizeSqliteUrl(databaseUrl: string): string {
  if (!databaseUrl.startsWith('file:') || databaseUrl.includes('connection_limit=')) {
    return databaseUrl;
  }
  const separator = databaseUrl.includes('?') ? '&' : '?';
  return `${databaseUrl}${separator}connection_limit=1&socket_timeout=15`;
}

export function createPrismaClient(databaseUrl?: string): PrismaClient {
  const rawUrl = databaseUrl ?? process.env.DATABASE_URL;
  return new PrismaClient(
    rawUrl
      ? {
          datasources: {
            db: { url: normalizeSqliteUrl(rawUrl) },
          },
        }
      : undefined,
  );
}

/**
 * Configures SQLite WAL journaling, busy timeout, and foreign keys for reliable concurrency.
 */
export async function configureSqlitePragmas(prisma: PrismaClient): Promise<void> {
  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
  await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
}

function isTransientSqliteLockError(err: unknown): boolean {
  if (err instanceof AppError) {
    return false;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return err.code === 'P1008' || err.code === 'P2028' || err.code === 'P2034';
  }
  if (err instanceof Error) {
    return /SQLITE_BUSY|database is locked|Socket timeout|transaction/i.test(err.message);
  }
  return false;
}

/**
 * Retries transient SQLite write-lock contention errors without swallowing domain errors.
 */
export async function withSqliteRetry<T>(fn: () => Promise<T>, maxAttempts = 25): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await fn();
    } catch (err) {
      if (!isTransientSqliteLockError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const jitterMs = 5 + Math.floor(Math.random() * 20);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
    }
  }
}
