import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../generated/client.js';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

const adapter = new PrismaMariaDb(env.DATABASE_URL);

export const prisma = new PrismaClient({ adapter });

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Coba koneksi ke MySQL dengan retry — penting saat container DB belum siap.
 */
export async function connectDatabase(
  retries = 10,
  delayMs = 2000,
): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      logger.info('Koneksi database berhasil');
      return;
    } catch (error) {
      const isLastAttempt = attempt === retries;
      logger.warn(
        { attempt, retries, err: error },
        isLastAttempt
          ? 'Database tidak dapat dijangkau'
          : 'Database belum siap, mencoba lagi...',
      );
      if (isLastAttempt) {
        throw error;
      }
      await sleep(delayMs);
    }
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
