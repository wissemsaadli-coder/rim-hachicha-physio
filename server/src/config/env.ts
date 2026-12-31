import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  REFRESH_TOKEN_REMEMBER_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  /** Address of the web app, used for links in emails. Defaults to the first CORS origin. */
  PUBLIC_APP_URL: z.string().url().optional(),
  CLINIC_TIMEZONE: z.string().default('Africa/Tunis'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /**
   * Encrypts the Gmail app password and WhatsApp token stored in the database.
   * Required in production; elsewhere a key is derived from JWT_REFRESH_SECRET.
   */
  MESSAGING_ENCRYPTION_KEY: z.string().min(32, 'MESSAGING_ENCRYPTION_KEY must be at least 32 characters').optional(),
  /** Set to "false" to stop the background sender (e.g. on extra API instances). */
  MESSAGING_WORKER: z.enum(['true', 'false']).default('true'),
  /** "true" on a sales demo only: see modules/demo. A real clinic never sets it. */
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /**
   * With DEMO_MODE: fill an empty database with the demo clinic at startup, and start
   * afresh when that data is older than this many hours. 0 leaves the data alone.
   */
  DEMO_RESET_HOURS: z.coerce.number().min(0).default(0),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  if (parsed.data.JWT_ACCESS_SECRET === parsed.data.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }
  const problems = productionProblems(parsed.data);
  if (problems.length) throw new Error(`Invalid production configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  return parsed.data;
}

/** The example values from .env.example, which must never protect real data. */
const PLACEHOLDER = /change-me|changeme|example|secret-here/i;

/** What a production server must not start with. Empty outside production. */
export function productionProblems(e: Env): string[] {
  if (e.NODE_ENV !== 'production') return [];
  const problems: string[] = [];
  if (!e.MESSAGING_ENCRYPTION_KEY) problems.push('MESSAGING_ENCRYPTION_KEY is required in production');
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'MESSAGING_ENCRYPTION_KEY'] as const) {
    if (e[key] && PLACEHOLDER.test(e[key])) problems.push(`${key} still holds the example value: generate a new random one`);
  }
  if (e.MESSAGING_ENCRYPTION_KEY && [e.JWT_ACCESS_SECRET, e.JWT_REFRESH_SECRET].includes(e.MESSAGING_ENCRYPTION_KEY)) {
    problems.push('MESSAGING_ENCRYPTION_KEY must differ from the JWT secrets');
  }
  return problems;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
