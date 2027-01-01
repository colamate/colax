/**
 * @name env.ts
 * @description 共享登录门 Host 的地址。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { config } from 'dotenv'
import { z } from 'zod'

// drizzle-kit 的 CJS 转换环境没有 import.meta.dirname，故用 import.meta.url 推导目录。
const currentDir = dirname(fileURLToPath(import.meta.url))

// 先加载仓库根 .env，再加载包内 .env；默认不覆盖已有进程环境。
config({
  path: [resolve(currentDir, '../../../../../../.env'), resolve(currentDir, '../../../../.env')],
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
      'https://local.hola.colajs.com,https://login.local.hola.colajs.com,https://hola.colajs.com,https://login.hola.colajs.com,https://local.manager.colajs.com,https://manager.colajs.com,https://ucenter.colamuse.com,https://hub.colamuse.com',
    ),
  /** 存储驱动：云端 MySQL、本地 SQLite 或 Cloudflare D1（SQLite 语义）。 */
  STORAGE_DRIVER: z.enum(['mysql', 'sqlite', 'd1']).default('mysql'),
  /** 桌面本地运行时根目录；为空时从 cwd 向上查找 pnpm-workspace.yaml。 */
  COLAX_RUNTIME_ROOT: z.string().default(''),
  DATABASE_URL: z.string().min(1).default('mysql://colax:colax@127.0.0.1:3306/colax'),
  /** SQLite 数据库文件；为空时使用 `<repo>/.dsh/hola.sqlite`。 */
  SQLITE_PATH: z.string().default(''),
  /** 本地运行时校验云端登录 token 时使用的云端 API 基地址。 */
  CLOUD_API_BASE: z.string().default(''),
  REDIS_URL: z.string().min(1).default('redis://127.0.0.1:6379'),

  JWT_SECRET: z.string().min(32).default('colax-local-development-secret-please-change'),
  JWT_ISSUER: z.string().min(1).default('colax'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(604800),

  SEED_MANAGER_EMAIL: z.email().default('admin@colajs.com'),
  SEED_MANAGER_PASSWORD: z.string().min(8).default('colax-admin-dev'),

  // 与 DeepSeek Harness Host 共享的内部密钥（M2 接入）。
  INTERNAL_API_TOKEN: z.string().min(1).default('colax-local-internal-token'),

  // 每用户 Harness Host：每个登录用户独立 DSH_HOME 与 MySQL 作用域，会话不会串用户。
  // 本地进程启动器仅用于开发；生产环境替换为每用户容器的编排器。
  DSH_LAUNCHER: z
    .enum(['process', 'disabled'])
    .default(
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test'
        ? 'disabled'
        : 'process',
    ),
  /** 共享登录门 Host 的地址。 */
  DSH_PORTAL_URL: z.string().min(1).default('http://127.0.0.1:4517'),
  /** 每用户启动的 Harness profile。 */
  DSH_PROFILE: z.string().min(1).default('web'),
  /** 每用户 DSH_HOME 根目录；为空时使用 `<repo>/.dsh/users`。 */
  DSH_HOME_ROOT: z.string().default(''),
  /**
   * 每用户 Host 的 `/api` 浏览器信任围栏额外允许的 authority（逗号分隔）。
   * 由反向代理从产品域名转发时必填，否则 `/api` 返回 403。
   */
  COLAX_DSH_TRUSTED_HOSTS: z.string().default(''),
  /** 同时运行的每用户 Host 上限。 */
  DSH_MAX_HOSTS: z.coerce.number().int().positive().default(16),
  /** 等待 Host 打印浏览器 URL 的秒数。 */
  DSH_START_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(90),
  /** 每用户 Host 中新会话的默认模型路由；默认走真实 DeepSeek 网关。 */
  COLAX_DEFAULT_PROVIDER: z.string().default('deepseek-official'),
  COLAX_DEFAULT_MODEL: z.string().default('deepseek-flash'),

  // Hola 内嵌 AI 会话：Server 直接拉起 `dsh --profile sdk`，由 Hola 自己渲染对话。
  // 用户未配置供应商时回退到真实 DeepSeek 网关；部署需提供 DEEPSEEK_API_KEY。
  OPENBOT_CHAT_PROVIDER: z.string().min(1).default('deepseek-official'),
  OPENBOT_CHAT_MODEL: z.string().min(1).default('deepseek-flash'),
  OPENBOT_CHAT_BASE_URL: z.string().default('https://api.deepseek.com'),
  OPENBOT_CHAT_API_KEY_ENV: z.string().min(1).default('DEEPSEEK_API_KEY'),
  /** 空闲超时秒数：连续无前端帧或 DSH 内部事件时暂停本轮，超时后 SSE 返回错误帧。 */
  OPENBOT_CHAT_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(180),
  /**
   * 每会话托管工作区的根目录。未显式指定目录的会话使用
   * `<root>/<ownerId>/<sessionId>`，也是删除时唯一允许清理的目录。
   * 为空时使用 `<repo>/.dsh/workspaces`。
   */
  HOLA_SESSION_WORKSPACE_ROOT: z.string().default(''),
  /** 首条用户消息后用 AI SDK 生成会话标题；测试环境始终跳过。 */
  HOLA_AUTO_TITLE: z.enum(['true', 'false']).default('true'),
  /** 供应商 API Key 加密的附加密钥；为空时复用 `JWT_SECRET`。 */
  PROVIDER_SECRET_KEY: z.string().default(''),

  // Skill / MCP 市场：skills.sh（搜索）与 Official MCP Registry（搜索/一键导入）。
  ASSET_MARKET_SKILLS_BASE_URL: z.string().min(1).default('https://skills.sh'),
  ASSET_MARKET_GITHUB_API_BASE_URL: z.string().min(1).default('https://api.github.com'),
  ASSET_MARKET_GITHUB_RAW_BASE_URL: z.string().min(1).default('https://raw.githubusercontent.com'),
  ASSET_MARKET_MCP_REGISTRY_BASE_URL: z
    .string()
    .min(1)
    .default('https://registry.modelcontextprotocol.io'),
  /** 可选 GitHub token，仅用于提高技能源码树读取的速率限制。 */
  ASSET_MARKET_GITHUB_TOKEN: z.string().default(''),

  // WebCli_PRO Chrome 扩展桥接：仅本机可访问的 daemon（127.0.0.1:19825）。
  // 云端部署默认关闭，避免在服务器主机上拉起无意义的本地 daemon。
  WEBCLI_ENABLED: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((value) => {
      if (value !== undefined) return value === 'true' || value === '1'
      const nodeEnv = process.env.NODE_ENV
      return (
        nodeEnv === undefined ||
        nodeEnv === 'development' ||
        process.env.STORAGE_DRIVER === 'sqlite' ||
        (process.env.COLAX_RUNTIME_ROOT ?? '') !== ''
      )
    }),
  /** WebCli_PRO daemon 端口；扩展端硬编码 19825，修改端口需同步重建扩展。 */
  WEBCLI_DAEMON_PORT: z.coerce.number().int().min(1).max(65535).default(19825),
  /** WebCli_PRO 包根目录；为空时按运行时资源目录与仓库路径自动解析。 */
  WEBCLI_PRO_ROOT: z.string().default(''),
  /** 扩展安装目录；为空时使用 `~/.hola/chrome-plugin/webcli/extension`。 */
  WEBCLI_INSTALL_DIR: z.string().default(''),

  // 邮箱校验与第三方 OAuth 登录/注册（Node 与 Cloudflare Workers 同构）。
  /** 验证链接与 ucenter OAuth 回调落地的前端基地址；为空时按开发环境回退。 */
  APP_PUBLIC_URL: z.string().default(''),
  /** Hola OAuth 回调落地的前端基地址；为空时回退本地 Hola 开发地址。 */
  HOLA_PUBLIC_URL: z.string().default(''),
  /** OAuth redirect_uri 基地址；为空时回退 APP_PUBLIC_URL。 */
  OAUTH_PUBLIC_BASE_URL: z.string().default(''),
  /** 邮件投递驱动：console 仅写日志（开发），resend/webhook 走 HTTP 接口。 */
  MAIL_DRIVER: z.enum(['console', 'smtp', 'resend', 'webhook']).default('console'),
  MAIL_FROM: z.string().default('Hola <no-reply@colamuse.com>'),
  /** SMTP 投递（仅 Node Server 支持；Cloudflare Worker 请使用 resend/webhook）。 */
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: booleanFromEnv.default(false),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  RESEND_API_KEY: z.string().default(''),
  MAIL_WEBHOOK_URL: z.string().default(''),
  MAIL_WEBHOOK_SECRET: z.string().default(''),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GITHUB_CLIENT_ID: z.string().default(''),
  GITHUB_CLIENT_SECRET: z.string().default(''),
})

export type Env = z.infer<typeof EnvSchema>

export const env: Env = EnvSchema.parse(process.env)

export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0)
