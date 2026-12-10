import fs from 'node:fs';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

// Muat .env dari root repo saat backend dijalankan dari folder /backend,
// atau dari folder saat ini untuk skenario lain.
const candidateEnvFiles = [
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '.env'),
];

for (const file of candidateEnvFiles) {
  if (fs.existsSync(file)) {
    loadDotenv({ path: file });
    break;
  }
}

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
  }
  return value;
}, z.boolean());

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: z.string().default('http://localhost:8080'),
  WEBHOOK_SECRET: z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.string().min(1).optional(),
  ),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),

  LLM_BASE_URL: z.string().url().default('https://api.deepseek.com'),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default('deepseek-chat'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),

  MOCK_EXTERNAL: booleanFromEnv.default(true),
  MOCK_NOTION_FAIL_FIRST: z.coerce.number().int().min(0).default(0),
  MOCK_WHATSAPP_FAIL_FIRST: z.coerce.number().int().min(0).default(0),
  HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  RETRY_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  RETRY_BASE_DELAY_MS: z.coerce.number().int().min(0).default(500),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Konfigurasi environment tidak valid — ${issues}`);
}

export const env = parsed.data;
export type Env = typeof env;
