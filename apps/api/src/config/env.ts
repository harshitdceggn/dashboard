import 'dotenv/config';
import { z } from 'zod';

// Fail fast on boot if config is wrong. No database/Redis/auth secrets to
// validate anymore - this service has no external dependencies by design
// (data comes from your company's dashboard, not a store this owns).
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  HOST: z.string().default('0.0.0.0'),

  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  RATE_LIMIT_MAX: z.coerce.number().default(600), // requests per window per IP
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),

  // Live transaction simulator - stands in for a real payment-provider
  // webhook/company-dashboard feed. Disable once wired to a real source.
  LIVE_SIMULATOR_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v === 'true'),
  LIVE_SIMULATOR_TPS: z.coerce.number().default(3), // simulated transactions/sec
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Invalid environment configuration:');
    console.error(parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
