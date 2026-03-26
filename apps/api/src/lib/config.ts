import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string(),
  MISTRAL_API_KEY: z.string().default(''),
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CORS_ORIGIN: z.string().optional(),
});

const parsed = envSchema.parse(process.env);

export const config = {
  databaseUrl: parsed.DATABASE_URL,
  mistralApiKey: parsed.MISTRAL_API_KEY,
  port: parsed.PORT,
  nodeEnv: parsed.NODE_ENV,
  logLevel: parsed.LOG_LEVEL,
  corsOrigin: parsed.CORS_ORIGIN,
} as const;
