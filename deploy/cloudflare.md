# Cloudflare 部署（colamuse.com）

本仓库在 Cloudflare 上运行五个 Worker 与一个 D1 数据库：

| 产品          | 源码             | Worker          | 域名 / 绑定                                     |
| ------------- | ---------------- | --------------- | ----------------------------------------------- |
| 官网          | `apps/website`   | `colax-website` | `colamuse.com`、`www.colamuse.com`（www 308）   |
| Hola 前端     | `apps/hola`      | `colax-hola`    | `hola.colamuse.com`，`/colax-api/*` 反代 API    |
| 用户中心      | `apps/ucenter`   | `colax-ucenter` | `ucenter.colamuse.com`，`/colax-api/*` 反代 API |
| Manager 前端  | `apps/manager`   | `colax-manager` | `manager.colamuse.com`，`/colax-api/*` 反代 API |
| Hola 云端 API | `apps/server`    | `colax-api`     | `api.colamuse.com`，绑定 D1 `DB`                |
| 数据库        | `apps/server/d1` | —               | D1 `colax-cloud`（SQLite 语义）                 |

## 前置条件

- Cloudflare 账号下的 `colamuse.com` Zone 已激活（NS 指向 Cloudflare）。
- `colamuse.com` Zone 必须保持 **Bot Fight Mode 关闭**（`bot_management.fight_mode = false`）。
  Bot Fight Mode 无法被 WAF 跳过规则豁免，开启后 GitHub Actions 托管 runner 执行
  `Production Smoke` 访问生产域名会被挑战并返回 HTTP 403，导致生产验证误报失败。
- 本机已登录 Cloudflare，或提供环境变量：

```sh
export CLOUDFLARE_API_TOKEN=...   # Workers Admin、Workers Routes Write、DNS Write、Zone Read、D1 Write
export CLOUDFLARE_ACCOUNT_ID=...
```

不要提交真实 Token；Wrangler 会把本地状态写入 `.wrangler/`（已忽略）。

## 官网 `apps/website`

- `apps/website/wrangler.jsonc`：Workers Static Assets + 小型 Worker。
- `www.colamuse.com` 统一 308 重定向到 `https://colamuse.com`（保留路径与查询串）；
  主域由 Worker 透传 `env.ASSETS`。
- SEO 事实源已同步：`src/index.html` canonical/OG、`public/sitemap.xml`、`public/robots.txt`、
  `src/common/config/site-content.ts` 的 `SITE.webUrl`。

```sh
pnpm deploy:website        # = pnpm --filter @colax/website deploy:cloudflare
```

## API Worker `colax-api` 与 D1

`apps/server/worker/index.ts` 在 Workerd 中复用现有业务路由（`registerApiRoutes`、健康探针）并
通过 `worker/fastify-lite.ts` 适配 Fastify 插件式路由；`worker/d1-client.ts` 以
`drizzle-orm/sqlite-proxy` 连接 D1 绑定 `DB`（`STORAGE_DRIVER=d1`），共享 SQLite 表定义
（`schema.sqlite.ts`）。

与 Node 进程的差异：

- 密码校验/哈希：新密码使用 WebCrypto `PBKDF2-SHA256`（`$pbkdf2-sha256$i=100000$...`），避免纯 JS Argon2 触发 Worker 资源超限；
  存量 Argon2id 哈希由 `worker/shims/argon2.ts` 使用 `hash-wasm`（WASM）兼容校验，并在登录成功后自动重哈希为 PBKDF2。
- Redis：`worker/shims/ioredis.ts` 为内存 stub，限流自动回退进程内计数。
- 对话：`worker/edge-chat.ts` 替代 `dsh` 子进程，直连供应商 OpenAI 兼容 `/chat/completions` 或
  Anthropic `/v1/messages` 流式接口，沿用 `chat/user`、`chat/assistant`、`chat/reasoning`、
  `chat/error`、`chat/stop`、`chat/notice` 事件和 SSE 帧协议；支持 `/plan`、`/goal`、`/permission`
  本地命令、会话历史与标题回填、停止生成与反馈。
- 不可用能力：本机工作区文件 / 终端（`node:fs`）、每用户 `dsh` Host、Harness 插件工具调用、
  审批/提问队列（接口保留但无活动队列）。工作区文件/终端在边缘返回 `400 WORKSPACE_CLOUD_UNSUPPORTED`，不影响对话主链路。
- 云端目录：`hola_workspaces` 持久化每用户个人目录 `/workspaces/<ownerId>`、新建工作目录与会话默认目录；
  `/openbot/fs/directories` 支持列举与新建目录，项目/会话路径限制在个人目录内且按 `owner_id` 隔离。

### 初始化 D1 schema 与 RBAC 种子

```sh
pnpm --filter @colax/server d1:schema          # 生成 apps/server/d1/schema.sql
pnpm exec wrangler d1 create colax-cloud       # 已创建：database_id 见 apps/server/wrangler.jsonc
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/schema.sql
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/seed.sql
```

### 迁移 MySQL 业务数据（一次性）

```sh
pnpm --filter @colax/server d1:export-data /private/tmp/colax-d1-data.sql
pnpm exec wrangler d1 execute colax-cloud --remote --file=/private/tmp/colax-d1-data.sql
```

`scripts/export-d1-data.ts` 按外键顺序导出以下表并做类型转换（`DATETIME → epoch ms`、JSON 文本化）：

`core_roles`、`core_permissions`、`core_operators`、`core_users`、`admin_managers`、
`core_role_permissions`、`core_user_roles`、`admin_manager_roles`、`hola_skills`、`hola_mcp_servers`、
`hola_agents`、`hola_ai_providers`、`hola_ai_provider_models`、`hola_workspaces`、`hola_projects`、
`hola_tasks`、`hola_resources`、`hola_sessions`、`hola_session_events`、`hola_session_files`、
`hola_session_attachments`、`hola_session_agents`、`hola_automations`、`hola_automation_runs`、
`core_audit_logs`。

不迁移：`__drizzle_migrations`、`dsh_sessions` / `dsh_session_events`（边缘无 DSH 运行时）、
`core_refresh_tokens`（旧登录会话失效，用户重新登录即可）。若先执行 `seed.sql` 后导入全量 SQL，
需要跳过 `core_roles` / `core_permissions` / `core_role_permissions` 三个冲突表（或先导数据再执行幂等 seed）。

### 配置密钥并部署

供应商 API Key 密文使用 `JWT_SECRET`（或 `PROVIDER_SECRET_KEY`）的 SHA-256 派生密钥加密，
部署 Worker 时必须使用与导出数据时相同的 `JWT_SECRET`：

```sh
grep '^JWT_SECRET=' .env | cut -d= -f2- | tr -d '\n' | \
  pnpm --filter @colax/server exec wrangler secret put JWT_SECRET --config wrangler.jsonc
pnpm deploy:api            # = pnpm --filter @colax/server deploy:cloudflare
```

`apps/server/wrangler.jsonc` 的 `vars` 包含 `NODE_ENV=production`、`STORAGE_DRIVER=d1`、
`JWT_ISSUER`、token 有效期、`CORS_ORIGINS`（含 `hola.colamuse.com`、`colamuse.com`、
`www.colamuse.com` 以及 Tauri WebView 来源）、`APP_PUBLIC_URL=https://ucenter.colamuse.com` 与
`HOLA_PUBLIC_URL=https://hola.colamuse.com`（Hola 发起 OAuth 时票据落回 Hola 回调页）。

部署后在仓库根执行生产在线版验证（也会在 `Desktop Release` 完成后由 `Production Smoke` 自动执行）：

```sh
pnpm verify:production:online
```

发布 GitHub Release 新桌面版本后，还需验证桌面安装包资产（统一版 `Hola_<version>_...` 与
Online 版 `Hola-Online_<version>_...` 共 6 个安装包及 `SHA256SUMS.txt`），并确认
`Production Smoke` 的 online / release 两个 job 全部通过：

```sh
pnpm verify:production:release
```

## Hola 前端 `apps/hola`

- `apps/hola/wrangler.jsonc`：Workers Static Assets（SPA 回退）+ Worker 同源反代 `/colax-api/*`。
- 浏览器端 Web 适配器固定使用 `apiBase = /colax-api`，Worker 将 `/colax-api/*` 转发到
  `vars.API_ORIGIN`（当前为 `https://api.colamuse.com`，去掉前缀）。
- 若 `API_ORIGIN` 为空，`/colax-api/*` 返回 `503 API_NOT_CONFIGURED`；配置后重新部署即可。

```sh
pnpm deploy:hola           # = pnpm --filter @colax/hola deploy:cloudflare
```

桌面在线版默认云端地址为 `https://api.colamuse.com`（`apps/hola/scripts/build-web-online.mjs`）。

## Manager 管理端 `apps/manager`

- `apps/manager/wrangler.jsonc`：Workers Static Assets（SPA 回退）+ Worker 同源反代 `/colax-api/*` → `https://api.colamuse.com`。
- `src/common/config/api.ts` 的 `resolveApiBase`：`127.0.0.1` / `localhost` 仍直连 `http://127.0.0.1:3000`，
  部署域名走同源 `/colax-api`（可用 `VITE_API_BASE` 覆盖）。
- Manager 的 `/manager/*` 接口由 `colax-api` Worker 同源提供，登录态仍是独立 JWT Bearer
  `colax.manager.session.v1`，不与 Hola Cookie 混用。

```sh
pnpm deploy:manager        # = pnpm --filter @colax/manager deploy:cloudflare
```

`apps/server/wrangler.jsonc` 的 `CORS_ORIGINS` 已包含 `https://manager.colamuse.com`。

## 用户中心 `apps/ucenter`（v0.72.0）

- `apps/ucenter/wrangler.jsonc`：Workers Static Assets（SPA 回退）+ Worker 同源反代 `/colax-api/*` → `https://api.colamuse.com`。
- 承载登录/注册、邮箱校验、Google/GitHub 绑定与个人资料管理；部署域名下 `colax.auth.v1` Cookie 使用父域 `colamuse.com`，与 `hola.colamuse.com` 共享登录态。

```sh
pnpm deploy:ucenter    # = pnpm --filter @colax/ucenter deploy:cloudflare
```

### D1 邮箱校验与第三方登录升级

```sh
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/migrations/0003_auth_profile.sql
```

本地 Node Server 如需真实投递验证码到邮箱，可在根 `.env` 配置 `MAIL_DRIVER=smtp`、
`SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS`（Gmail 应用专用密码或 QQ 邮箱授权码）；
未配置时默认 `console`，验证码仅输出到 Server 日志，前端会明确提示。Cloudflare Workers 不支持 SMTP，
必须使用 `resend` 或 `webhook`。

`apps/server/wrangler.jsonc` 已配置 `APP_PUBLIC_URL=https://ucenter.colamuse.com`、
`OAUTH_PUBLIC_BASE_URL=https://api.colamuse.com`、`MAIL_DRIVER=resend` 与 ucenter CORS。需在 `colax-api` Worker 设置密钥：

```sh
for key in RESEND_API_KEY GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET; do
  grep "^${key}=" .env | cut -d= -f2- | tr -d '\n' | \
    pnpm --filter @colax/server exec wrangler secret put "$key" --config wrangler.jsonc
done
```

Google OAuth 回调地址：`https://api.colamuse.com/auth/oauth/google/callback`；
GitHub OAuth 回调地址：`https://api.colamuse.com/auth/oauth/github/callback`。

## Hub 门户 `apps/hub`（v0.73.0）

- `apps/hub/wrangler.jsonc`：Workers Static Assets（含 `not_found_handling: "single-page-application"` 与 `run_worker_first: ["/colax-api/*"]`）+ Worker 同源反代 `/colax-api/*` → `https://api.colamuse.com`，绑定域名 `hub.colamuse.com`。
- 承载官方验证资产目录、发布审核、一键安装、心愿需求池与审核台；用户态复用父域 `colax.auth.v1` Cookie，管理员审核台在 Hub 内以 manager JWT 独立登录。

```sh
# 1. D1 迁移（新增 hub_* 与 hola_templates）
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/migrations/0004_hub.sql
# 1.1 写入幂等 RBAC 与 7 个官方认证 Hub 资产
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/seed.sql
# 2. 部署 API（含 /hub/* 与 hub.colamuse.com CORS）
pnpm deploy:api
# 3. 部署 Hub 门户
pnpm deploy:hub
```

`apps/server/wrangler.jsonc` 的 `CORS_ORIGINS` 已包含 `https://hub.colamuse.com`。

## 验证

```sh
curl -I https://colamuse.com/
curl -I https://www.colamuse.com/            # 308 → https://colamuse.com/
curl -s https://colamuse.com/robots.txt
curl -s https://api.colamuse.com/healthz     # {"status":"ok",...}
curl -s https://hola.colamuse.com/ | head
curl -s https://hola.colamuse.com/colax-api/healthz
curl -s https://manager.colamuse.com/ | head
curl -s https://manager.colamuse.com/colax-api/healthz
curl -s https://ucenter.colamuse.com/ | head
curl -s https://ucenter.colamuse.com/colax-api/healthz
curl -s https://hub.colamuse.com/ | head
curl -s https://hub.colamuse.com/colax-api/hub/assets
```

API Worker 上同时提供 Hola 与 Manager 接口，Manager 登录：

```sh
curl -s -X POST https://manager.colamuse.com/colax-api/manager/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@colajs.com","password":"..."}'
```

接口冒烟示例：

```sh
# 注册 / 登录 / 创建会话（token 来自注册或登录响应）
curl -s -X POST https://hola.colamuse.com/colax-api/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"you@example.com","password":"..."}'
curl -s https://hola.colamuse.com/colax-api/sessions -H "authorization: Bearer $TOKEN"
```

## 相关文件

- `apps/website/wrangler.jsonc`、`apps/website/worker/index.ts`
- `apps/hola/wrangler.jsonc`、`apps/hola/worker/index.ts`
- `apps/manager/wrangler.jsonc`、`apps/manager/worker/index.ts`
- `apps/ucenter/wrangler.jsonc`、`apps/ucenter/worker/index.ts`
- `apps/hub/wrangler.jsonc`、`apps/hub/worker/index.ts`
- `apps/server/wrangler.jsonc`、`apps/server/worker/*`、`apps/server/d1/{schema,seed}.sql`
- `apps/server/scripts/{dump-d1-schema,export-d1-data}.ts`
- 单元测试：`apps/website/test/unit/cloudflare.test.ts`、
  `apps/hola/test/unit/cloudflare-worker.test.ts`、
  `apps/manager/test/unit/cloudflare-worker.test.ts`、
  `apps/server/tests/method/worker/fastify-lite.test.ts`
