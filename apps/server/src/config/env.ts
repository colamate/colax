import { resolve } from 'node:path'

import { config } from 'dotenv'
import { z } from 'zod'

// Load the workspace-level .env first, then a package-local override if present.
config({
  path: [
    resolve(import.meta.dirname, '../../../../.env'),
    resolve(import.meta.dirname, '../../.env'),
  ],
  quiet: true,
})

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((value) => value === 'true' || value === '1')

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TRUST_PROXY: booleanFromEnv,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z
    .string()
    .default(
      'https://local.hola.colajs.com,https://login.local.hola.colajs.com,https://hola.colajs.com,https://login.hola.colajs.com,https://local.manager.colajs.com,https://manager.colajs.com',
    ),
  DATABASE_URL: z.string().min(1).default('mysql://colax:colax@127.0.0.1:3306/colax'),
  REDIS_URL: z.string().min(1).default('redis://127.0.0.1:6379'),

  JWT_SECRET: z.string().min(32).default('colax-local-development-secret-please-change'),
  JWT_ISSUER: z.string().min(1).default('colax'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(604800),

  SEED_MANAGER_EMAIL: z.email().default('admin@colajs.com'),
  SEED_MANAGER_PASSWORD: z.string().min(8).default('colax-admin-dev'),

  // Internal secret shared with the DeepSeek Harness host (wired in M2).
  INTERNAL_API_TOKEN: z.string().min(1).default('colax-local-internal-token'),

  // Per-user Harness Hosts. Each signed-in user gets a Host process with its
  // own DSH_HOME and MySQL user scope, so sessions cannot cross users. This
  // local process launcher is a development convenience; a deployment replaces
  // it with an orchestrator that starts one container per user.
  DSH_LAUNCHER: z
    .enum(['process', 'disabled'])
    .default(
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test'
        ? 'disabled'
        : 'process',
    ),
  /** Shared Host that serves the sign-in gate. */
  DSH_PORTAL_URL: z.string().min(1).default('http://127.0.0.1:4517'),
  /** Harness profile launched per user. */
  DSH_PROFILE: z.string().min(1).default('web'),
  /** Root for per-user DSH_HOME directories; empty means `<repo>/.dsh/users`. */
  DSH_HOME_ROOT: z.string().default(''),
  /**
   * Extra authorities every per-user Host accepts for its `/api` browser-trust
   * fence (comma separated, e.g. `local.hola.colajs.com`). Needed when a reverse
   * proxy serves the Hosts from the product domain instead of loopback.
   */
  COLAX_DSH_TRUSTED_HOSTS: z.string().default(''),
  /** Maximum concurrently running per-user Hosts. */
  DSH_MAX_HOSTS: z.coerce.number().int().positive().default(16),
  /** How long to wait for a Host to print its browser URL, in seconds. */
  DSH_START_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(90),
  /**
   * Default model route for new sessions inside per-user Hosts. Empty values
   * leave the Harness profile default in place.
   */
  COLAX_DEFAULT_PROVIDER: z.string().default(''),
  COLAX_DEFAULT_MODEL: z.string().default(''),

  // Hola 内嵌 AI 会话：Server 直接拉起 `dsh --profile sdk`，由 Hola 自己渲染对话。
  // 默认指向本地 OpenAI 兼容 stub；生产改成 deepseek-official / deepseek-flash，
  // 并提供 DEEPSEEK_API_KEY。
  OPENBOT_CHAT_PROVIDER: z.string().min(1).default('colax-mock'),
  OPENBOT_CHAT_MODEL: z.string().min(1).default('mock-chat'),
  OPENBOT_CHAT_BASE_URL: z.string().default('http://127.0.0.1:4599/v1'),
  OPENBOT_CHAT_API_KEY_ENV: z.string().min(1).default('COLAX_MOCK_API_KEY'),
  /** How long one assistant turn may take before the stream reports a timeout. */
  OPENBOT_CHAT_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(180),
})

export type Env = z.infer<typeof EnvSchema>

export const env: Env = EnvSchema.parse(process.env)

export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0)
