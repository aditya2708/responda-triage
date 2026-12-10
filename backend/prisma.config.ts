import path from 'node:path';
import { config } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

// Muat .env dari root repository (backend dijalankan dari folder /backend).
config({ path: path.resolve(process.cwd(), '../.env') });
// Fallback untuk penggunaan dari root repository / backend/.env.
config();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL'),
  },
});
