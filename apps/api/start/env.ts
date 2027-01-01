import { Env } from '@adonisjs/core/env';

const hasDatabaseUrl = () => !!process.env.DATABASE_URL && process.env.NODE_ENV !== 'test';

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  // The HTTP server binds to PORT/HOST (read by Adonis itself; defaults 3333 /
  // localhost). Keep API_URL in step with PORT so exported mock URLs resolve.
  PORT: Env.schema.number.optional(),
  HOST: Env.schema.string.optional(),
  // Reverse proxies whose X-Forwarded-* headers count, see config/app.ts.
  TRUST_PROXY: Env.schema.string.optional(),
  // The header in which the host puts the visitor's address, for hosts that overwrite it.
  CLIENT_IP_HEADER: Env.schema.string.optional(),
  APP_SECRET: Env.schema.string(),

  // One address for a hosted database, or its parts.
  DATABASE_URL: Env.schema.string.optional(),
  DB_HOST: Env.schema.string.optionalWhen(hasDatabaseUrl),
  DB_PORT: Env.schema.number.optionalWhen(hasDatabaseUrl),
  DB_USER: Env.schema.string.optionalWhen(hasDatabaseUrl),
  DB_PASSWORD: Env.schema.string.optionalWhen(hasDatabaseUrl),
  DB_DATABASE: Env.schema.string.optionalWhen(hasDatabaseUrl),

  // One address for a hosted Redis (rediss:// = TLS), or its parts.
  REDIS_URL: Env.schema.string.optional(),
  REDIS_HOST: Env.schema.string.optional(),
  REDIS_PORT: Env.schema.number.optional(),
  REDIS_PASSWORD: Env.schema.string.optional(),
  // Caching. CACHE_ENABLED defaults to true when unset (global kill switch).
  // TTLs are in seconds; defaults applied in the cache service when unset.
  CACHE_ENABLED: Env.schema.boolean.optional(),
  CACHE_TTL_MOCK: Env.schema.number.optional(),
  CACHE_TTL_ENTITY: Env.schema.number.optional(),
  // Root namespace for every cache key (default `mockflow:cache:`). Tests use
  // their own (see .env.test) so they can never touch the dev cache.
  CACHE_PREFIX: Env.schema.string.optional(),

  // Mock traffic per minute, from one address and to one project (0 = no limit).
  MOCK_LIMIT_PER_IP: Env.schema.number.optional(),
  MOCK_LIMIT_PER_PROJECT: Env.schema.number.optional(),
  // How long request logs are kept, and how many per project.
  REQUEST_LOG_DAYS: Env.schema.number.optional(),
  REQUEST_LOG_MAX_PER_PROJECT: Env.schema.number.optional(),

  API_URL: Env.schema.string.optional(),
  APP_URL: Env.schema.string.optional(),
  SMTP_HOST: Env.schema.string.optional(),
  SMTP_PORT: Env.schema.number.optional(),
  SMTP_SECURE: Env.schema.boolean.optional(),
  SMTP_USER: Env.schema.string.optional(),
  SMTP_PASS: Env.schema.string.optional(),
  SMTP_FROM: Env.schema.string.optional(),
  MAILTRAP_TOKEN: Env.schema.string.optional(),
  BREVO_API_KEY: Env.schema.string.optional(),

  // Optional local-scheduler (https://github.com/AfsarTanvir/local-scheduler-) for
  // scheduled mock calls. Unset SCHEDULER_URL => the feature reports "not configured".
  // SCHEDULER_TARGET_URL is how the scheduler reaches this API (defaults to API_URL);
  // set it when they run on different hosts, e.g. http://host.docker.internal:3333.
  SCHEDULER_URL: Env.schema.string.optional(),
  SCHEDULER_API_KEY: Env.schema.string.optional(),
  SCHEDULER_TARGET_URL: Env.schema.string.optional(),

  // AI assistant: optional gateway/proxy in front of each provider's API (operators
  // only, never user input). Unset => the provider's public API.
  AI_ANTHROPIC_BASE_URL: Env.schema.string.optional(),
  AI_OPENAI_BASE_URL: Env.schema.string.optional(),
  AI_GEMINI_BASE_URL: Env.schema.string.optional(),
  AI_OPENROUTER_BASE_URL: Env.schema.string.optional(),

  // Platform "master agency": the company whose active members are super-admins.
  // Unset => the super-admin feature is dormant (every /api/admin route 403s).
  MASTER_COMPANY_SLUG: Env.schema.string.optional(),
  MASTER_COMPANY_MIN_ROLE: Env.schema.enum.optional([
    'owner',
    'admin',
    'member',
    'viewer',
  ] as const),
});
