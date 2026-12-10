import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase, prisma } from './db/prisma.js';
import { logger } from './lib/logger.js';
import {
  startTriageWorker,
  stopTriageWorker,
} from './services/triage/worker.js';

async function main(): Promise<void> {
  await connectDatabase();
  await startTriageWorker();

  const app = createApp();
  const server = createServer(app);

  server.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, nodeEnv: env.NODE_ENV },
      `Server berjalan di http://localhost:${env.PORT}`,
    );
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Menerima signal shutdown');
    stopTriageWorker();
    server.close(() => {
      void disconnectDatabase()
        .catch((error) => logger.error({ err: error }, 'Gagal disconnect DB'))
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch(async (error: unknown) => {
  logger.fatal({ err: error }, 'Gagal menjalankan server');
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
