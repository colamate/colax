# API（v0.0.1 / M1）

Base URL：本地 `http://localhost:3000`；生产由网关统一代理。

所有接口路径集中定义在 `apps/server/src/servers/biz/router.ts` 的 `API_ROUTES`（`prefix` + `path` 派生 `full`）；路由模块只引用其中的 `path`，前缀由 `biz/routes.ts` 通过 `mountRouteGroup` 统一挂载。本文档的路径必须与该 router 保持一致。

所有响应为 JSON。错误统一为：

```json
{ "error": { "code": "SOME_CODE", "message": "human readable", "details": {} } }
```

## 认证（产品端 users，v0.72.1 邮箱验证码注册与第三方登录）

| 方法   | 路径                             | 说明                                      | 鉴权   | 限流                   |
| ------ | -------------------------------- | ----------------------------------------- | ------ | ---------------------- |
| POST   | `/auth/email/code`               | 发送 6 位注册验证码，不创建账号           | 无     | 5 次 / 分钟 / IP+邮箱  |
| POST   | `/auth/register`                 | 校验同一邮箱最新验证码后创建已验证账号    | 无     | 10 次 / 分钟 / IP+邮箱 |
| POST   | `/auth/email/verify`             | 存量未验证账号激活（6 位码或链接 token）  | 无     | 20 次 / 分钟 / IP+邮箱 |
| POST   | `/auth/email/resend`             | 存量未验证账号重发邮件（60 秒冷却）       | 无     | 5 次 / 分钟 / IP+邮箱  |
| POST   | `/auth/login`                    | 邮箱密码登录；未验证邮箱返回 403          | 无     | 10 次 / 分钟 / IP+邮箱 |
| POST   | `/auth/refresh`                  | 刷新令牌轮换（旧令牌立即失效）            | 无     | 30 次 / 分钟 / IP      |
| POST   | `/auth/logout`                   | 撤销 refresh token，返回 204              | 无     | —                      |
| POST   | `/auth/email/change-request`     | 向拟更换的新邮箱发送校验码                | Bearer | 5 次 / 分钟 / 用户     |
| POST   | `/auth/email/change-confirm`     | 校验新邮箱后生效                          | Bearer | 20 次 / 分钟 / 用户    |
| GET    | `/auth/oauth/providers`          | 查询 Google/GitHub 配置与当前绑定状态     | 可选   | —                      |
| GET    | `/auth/oauth/:provider/start`    | `?mode=login\|bind&redirect=/profile` 302 | 无     | —                      |
| GET    | `/auth/oauth/:provider/callback` | 校验 state、归并身份并 302 到一次性票据   | 无     | 30 次 / 分钟 / IP      |
| POST   | `/auth/oauth/ticket`             | 一次性票据换取 `{ user, tokens }`         | 无     | 30 次 / 分钟 / IP      |
| DELETE | `/auth/oauth/:provider`          | 解绑第三方（须保留至少一种登录方式）      | Bearer | —                      |
| GET    | `/me`                            | 当前用户、角色、权限、资料与绑定状态      | Bearer | —                      |
| GET    | `/me/profile`                    | 个人中心资料与第三方绑定状态              | Bearer | —                      |
| PATCH  | `/me/profile`                    | 更新用户名、GitHub 地址、国家、经历与详情 | Bearer | —                      |

### 注册与邮箱校验（两步闭环）

第一步：请求发送 6 位验证码，此时**不创建账号**；60 秒冷却、每小时 5 次。

```http
POST /auth/email/code
Content-Type: application/json

{ "email": "user@example.com" }
```

`200`：`{ "verification": { "email": "user@example.com", "expiresIn": 600, "channel": "code", "delivery": "smtp" } }`。`delivery` 为实际投递渠道：`console`（开发日志）、`smtp`（Node SMTP）、`resend` / `webhook`（HTTP，Workers 兼容）。

第二步：用户从邮箱复制验证码，随用户名、邮箱、密码一并提交；后端**只校验同一邮箱最新一条未消费验证码**，通过后才创建 `email_verified_at` 非空的账号并返回登录态。

```http
POST /auth/register
Content-Type: application/json

{ "email": "user@example.com", "password": "password-123", "displayName": "Hola", "code": "123456" }
```

`201`：`{ "user": { "...": "..." }, "tokens": { "...": "..." } }`。验证码错误或过期返回 `400 INVALID_VERIFICATION_CODE` / `VERIFICATION_EXPIRED` 且**不创建用户**；验证码 10 分钟有效、最多 5 次错误、一次性消费。`/auth/email/verify` 与 `/auth/email/resend` 仅用于存量未验证账号兼容。

### Google / GitHub 登录与绑定

- `GET /auth/oauth/google/start?mode=login&redirect=/` 与 `GET /auth/oauth/github/start?...` 302 到第三方授权页；Google scope 为 `openid email profile`，GitHub 为 `read:user user:email`（以 `/user/emails` 的 `primary && verified` 为准）。
- 回调校验 HMAC state 与已验证邮箱，按 `(provider, provider_user_id)` → 已验证邮箱 → 新建账号的顺序归并；若命中存量未验证账号，因邮箱所有权已由第三方证实，自动置为已验证、清空其预置密码并绑定（防止他人预占邮箱），然后登录。
- 回调 302 到 `${APP_PUBLIC_URL}/auth/callback#ticket=...`，前端用 `POST /auth/oauth/ticket` 一次性换取 `{ user, tokens }`；跳转 fragment 避免 token 进入服务端日志与 Referer。
- `mode=bind` 需携带当前登录态 Cookie 或 Bearer；同一身份或同一 provider 已绑定时返回 `409 OAUTH_ALREADY_BOUND`。

### `/me` 与个人中心资料

```http
GET /me
Authorization: Bearer <accessToken>
```

```json
{
  "user": { "...": "..." },
  "roles": ["user"],
  "permissions": [
    "session:read",
    "session:create",
    "session:delete",
    "provider:manage",
    "extension:manage"
  ],
  "profile": {
    "displayName": "Hola",
    "githubUrl": "https://github.com/dbxiao",
    "country": "中国",
    "workExperience": [
      { "company": "...", "role": "...", "startDate": "", "endDate": "", "description": "" }
    ],
    "education": [
      {
        "school": "...",
        "degree": "",
        "major": "",
        "startDate": "",
        "endDate": "",
        "description": ""
      }
    ],
    "bio": "..."
  },
  "oauth": [{ "provider": "google", "connected": true, "email": "...", "connectedAt": "..." }]
}
```

`PATCH /me/profile` 接受上述 `profile` 中除邮箱外的任意字段；邮箱只能走 `/auth/email/change-request` + `/auth/email/change-confirm` 校验闭环。登录返回 `{ user, tokens }`；刷新返回 `{ tokens }`。刷新令牌为一次性轮换，重放旧令牌返回 `401 INVALID_REFRESH_TOKEN`。

## 会话（用户隔离）

所有 `/sessions` 路由都要求 `Authorization: Bearer <accessToken>`。`owner_id` 取自 JWT 的 `sub`，
**不接受请求体/查询参数传入**；所有查询都带 `owner_id` 条件，其它用户的会话按 404 处理，
不会泄露会话是否存在。

| 方法   | 路径                     | 说明                                                                                                                                                                                                                     |
| ------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/sessions`              | 当前用户的会话列表，可按 `?status=active\|archived` 过滤；软删除的会话不返回                                                                                                                                             |
| POST   | `/sessions`              | 创建会话：`{ title?, providerKind?, model?, projectId?, workspaceDir?, agentIds?, attachments? }`；`title` 省略时用「新对话」，首条 `chat/user` 写入后自动取前 20 字；云端省略 `workspaceDir` 时分配个人目录下的会话目录 |
| GET    | `/sessions/:id`          | 会话详情（仅本人），含 `agentIds[]` 与 `attachments[]`                                                                                                                                                                   |
| PATCH  | `/sessions/:id`          | 修改标题/状态/项目/目录/成员/附件，以及 `providerKind`/`model`/`reasoningEffort`/`contextWindow`/`maxOutput` 会话级模型参数（仅本人，数组为整组替换）                                                                    |
| DELETE | `/sessions/:id`          | 软删除会话（仅本人，204）：写 `deleted_at`，删除会话专属目录，事件与附件保留审计                                                                                                                                         |
| POST   | `/sessions/batch-delete` | 批量软删除 `{ ids: string[] }` → `{ deleted, ids }`；不属于本人的 id 静默忽略                                                                                                                                            |
| GET    | `/sessions/:id/events`   | 事件日志（仅本人）                                                                                                                                                                                                       |
| POST   | `/sessions/:id/events`   | 追加事件 `{ type, payload }`，seq 自动递增（仅本人）                                                                                                                                                                     |
| GET    | `/sessions/search`       | 全文搜索 `{ q, limit? }`，按标题与聊天消息内容返回会话及 `searchMatch` 命中片段（仅本人）                                                                                                                                |
| POST   | `/sessions/:id/branch`   | 以 `{ beforeEventId }` 指向的 `chat/user` 事件为锚点创建分支会话：只复制锚点前历史、附件与成员，源会话不变；返回 `201 { session }`（仅本人）                                                                             |

- 未传 `workspaceDir` 的会话会在 `HOLA_SESSION_WORKSPACE_ROOT`（本地默认 `<repo>/.dsh/workspaces`，
  云端默认 `/workspaces`）下获得一个专属目录；删除时只清理这个托管目录，用户自选的项目目录不会被删除。
- 云端（`STORAGE_DRIVER=d1`）个人目录为 `/workspaces/<ownerId>`；显式 `workspaceDir` 或项目 `path`
  必须位于个人目录内且已存在（越界 `403 WORKSPACE_PATH_OUTSIDE_PERSONAL`，不存在
  `404 WORKSPACE_DIRECTORY_NOT_FOUND`）。

### 会话工作区文件（右侧栏）

浏览与预览当前会话 `workspaceDir` 内的文件；路径经 `realpath` 解析后必须仍在工作区内。

| 方法 | 路径                                 | 说明                                                                     |
| ---- | ------------------------------------ | ------------------------------------------------------------------------ |
| GET  | `/sessions/:id/workspace?path=`      | 列出一层目录；`path` 省略时为根；最多 1000 条，目录优先、隐藏文件标记    |
| GET  | `/sessions/:id/workspace/file?path=` | 读取文本预览；≤512KB 且非二进制才返回 `content`，否则 `binary/truncated` |

- owner 取自 JWT；越界返回 `403 WORKSPACE_PATH_OUTSIDE`；不存在 `404 WORKSPACE_PATH_NOT_FOUND`；
  不是目录/文件分别 `400 WORKSPACE_NOT_DIRECTORY` / `400 WORKSPACE_NOT_FILE`；
  会话无目录 `400 SESSION_WORKSPACE_MISSING`。
- 路径支持工作区相对路径或绝对路径，但解析后必须落在根内；符号链接按真实路径校验。
- 二进制与超限只返回元信息，不返回内容；预览不写入磁盘。
- 云端 D1 不提供真实磁盘文件与子进程：上述接口返回 `400 WORKSPACE_CLOUD_UNSUPPORTED`，前端展示中文指引。

## 目录选择与新建（`/openbot/fs/directories`）

| 方法 | 路径                            | 说明                                                                                                                                                                                  |
| ---- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET  | `/openbot/fs/directories?path=` | 列举目录。本地模式默认用户主目录并从磁盘读取子目录；云端默认 `/workspaces/<ownerId>`，从 `hola_workspaces` 读取 `kind=directory` 的子目录，返回 `{ path, parent, home, directories }` |
| POST | `/openbot/fs/directories`       | 新建工作目录 `{ parentPath?, name }` → `201 { directory: { name, path } }`；本地模式在磁盘执行 `mkdir`，云端写入 `hola_workspaces` 并限制在个人目录内                                 |

- 目录名不允许为空、超过 128 字符或包含 `/`、`\`、空字节与控制字符（`400 WORKSPACE_NAME_INVALID`）；
  已存在返回 `409 WORKSPACE_PATH_TAKEN`；父目录不存在返回 `404 FS_DIRECTORY_NOT_FOUND`。
- 云端禁止 `..`、相对路径、反斜杠与访问其他用户的个人目录，越界返回 `403 WORKSPACE_PATH_OUTSIDE_PERSONAL`。
- 目录选择器在初始路径失效时（例如云端会话曾保存本机路径）自动回退到个人目录/主目录。

## Harness 用户 Host

Harness 上游是单用户进程，因此每个登录用户由 Server 拉起独立的 `dsh web`（独立 `DSH_HOME` +
MySQL `user_id` 作用域）。客户端登录成功后调用本接口，拿到属于自己的 Host 地址并跳转。

| 方法 | 路径            | 说明                                                                                                                  |
| ---- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| POST | `/hosts/ensure` | 确保当前用户的 Host 正在运行；可带 `{ workspaceDir }` 让 Host 以该目录为默认工作区；返回 `{ userId, url, portalUrl }` |
| GET  | `/hosts/route`  | 供 nginx `auth_request` 调用：读 Cookie 返回 Host 端口响应头                                                          |

- `Authorization: Bearer <accessToken>` 必需；用户身份取自 JWT `sub`，不接受请求体传入。
- 本地开发用进程启动器；`DSH_LAUNCHER=disabled` 时返回 `503 HOST_LAUNCHER_DISABLED`。
- 生产部署替换为每用户容器编排，接口契约保持不变。
- `/hosts/route` 不接受 Bearer，只接受 `colax.auth.v1` Cookie（与产品端共享登录态同源）：
  校验 Cookie 里的 access token 与 `userId` 一致、账号可用后，返回 `204` 和
  `x-colax-host-port: <port>`；无 Cookie / token 失效 / 账号禁用分别返回 `401` / `401` / `403`。
  它是给反向代理用的内部接口，浏览器不应直接依赖。

Host 进程自身还暴露两个同源只读接口（`@colax/hola-host`，不带产品鉴权，只能读到本 Host 的公开信息）：

| 方法 | 路径                  | 说明                                                                              |
| ---- | --------------------- | --------------------------------------------------------------------------------- |
| GET  | `/api/colax/identity` | `{ userId, portalUrl }`；`userId=null` 表示这是共享登录门                         |
| GET  | `/api/colax/health`   | 同上，外加 `credentialWarnings[]`：模型密钥与服务商不匹配时的中文说明（不含密钥） |

## 认证（管理端 managers）

| 方法 | 路径                    | 说明                                        |
| ---- | ----------------------- | ------------------------------------------- |
| POST | `/manager/auth/login`   | 管理员登录（种子账号 `SEED_MANAGER_EMAIL`） |
| POST | `/manager/auth/refresh` | 刷新令牌                                    |
| POST | `/manager/auth/logout`  | 撤销 refresh token                          |
| GET  | `/manager/me`           | 管理员资料、角色、权限                      |

用户令牌与管理端令牌使用不同 audience，不可混用（管理端令牌访问 `/me` 返回 401）。

## 管理端业务接口

以下接口均由 `@colax/manager` Web 调用，需要 `Authorization: Bearer <manager accessToken>`，
并额外要求对应权限（`authenticateManager` → `requirePermission`）。列表查询支持
`query`、`status`、`page`（默认 1）、`pageSize`（默认 20，最大 100）。

### 用户管理（产品端注册用户）

| 方法  | 路径                          | 权限         | 说明                                                               |
| ----- | ----------------------------- | ------------ | ------------------------------------------------------------------ |
| GET   | `/manager/users`              | `user:read`  | `{ users, total, page, pageSize }`，支持 `query/status/operatorId` |
| GET   | `/manager/users/:id`          | `user:read`  | `{ user }`，含角色、运营商、会话数与最近会话时间                   |
| PATCH | `/manager/users/:id/status`   | `user:write` | `{ status: 'active'\|'disabled' }` → `{ user }`，禁用即黑名单      |
| PUT   | `/manager/users/:id/roles`    | `role:write` | `{ roleCodes: string[] }` → `{ roles }`，全量替换                  |
| PUT   | `/manager/users/:id/operator` | `user:write` | `{ operatorId: string \| null }` → `{ user }`，分配/解除运营商归属 |

### Hola 运营（Alpha Admin）

| 方法   | 路径                                 | 权限                | 说明                                                                                           |
| ------ | ------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/manager/hola/sessions/dashboard`   | `hola:session:read` | `?granularity=today\|day\|week\|month`，返回总计与时间桶趋势                                   |
| GET    | `/manager/hola/sessions`             | `hola:session:read` | `?searchField=all\|title\|user\|sessionId\|model&query&status&operatorId`                      |
| GET    | `/manager/hola/sessions/:id`         | `hola:session:read` | 会话详情：归属、模型、目录、消息/事件/附件/文件计数                                            |
| GET    | `/manager/hola/sessions/:id/preview` | `hola:session:read` | 最近 200 条用户/助手消息预览                                                                   |
| GET    | `/manager/hola/operators/dashboard`  | `operator:read`     | `?granularity=...&operatorId=...`，含运营商拆分                                                |
| GET    | `/manager/hola/operators`            | `operator:read`     | 运营商分页列表（名称/编码/联系人检索、状态筛选、关联用户数）                                   |
| GET    | `/manager/hola/operators/:id`        | `operator:read`     | 运营商详情                                                                                     |
| POST   | `/manager/hola/operators`            | `operator:write`    | 新建运营商 `{ code, name, contactName?, contactEmail?, contactPhone?, description?, status? }` |
| PATCH  | `/manager/hola/operators/:id`        | `operator:write`    | 更新运营商字段                                                                                 |
| DELETE | `/manager/hola/operators/:id`        | `operator:write`    | 删除运营商（204），关联用户保留并解除归属                                                      |

会话看板的「会话用户数」按非软删除会话的 `owner_id` 去重，「会话次数」为创建会话数；
运营商看板通过 `core_users.operator_id` 归属聚合，未归属用户单独展示为「未归属运营商」。

### 权限管理

| 方法   | 路径                           | 权限            | 说明                                                     |
| ------ | ------------------------------ | --------------- | -------------------------------------------------------- |
| GET    | `/manager/roles`               | `role:read`     | `?scope=user\|manager\|both`，返回角色 + 权限 + 使用人数 |
| POST   | `/manager/roles`               | `role:write`    | 新建自定义角色（内置角色不可覆盖）                       |
| PATCH  | `/manager/roles/:code`         | `role:write`    | 改名/说明/权限；内置角色返回 `ROLE_BUILTIN_READONLY`     |
| DELETE | `/manager/roles/:code`         | `role:write`    | 已分配角色返回 `ROLE_IN_USE`                             |
| GET    | `/manager/permissions`         | `role:read`     | 权限目录                                                 |
| GET    | `/manager/managers`            | `manager:read`  | 管理端账号列表                                           |
| GET    | `/manager/managers/:id`        | `manager:read`  | 管理端账号详情                                           |
| POST   | `/manager/managers`            | `manager:write` | 新建管理员 `{ email, password, displayName, roleCodes }` |
| PATCH  | `/manager/managers/:id/status` | `manager:write` | 启用/禁用                                                |
| PUT    | `/manager/managers/:id/roles`  | `role:write`    | 全量替换管理员角色                                       |

角色 `scope` 限制分配对象：`user` 只能给注册用户、`manager` 只能给管理员、`both` 通用；
违反返回 `ROLE_SCOPE_MISMATCH`。内置角色（`user`、`super_admin`、`admin`、`operator`）不可改删，
避免管理员把自己锁在系统外。所有写操作都会写一条 `core_audit_logs`。

### 审计日志

| 方法 | 路径                  | 权限         | 说明                                         |
| ---- | --------------------- | ------------ | -------------------------------------------- |
| GET  | `/manager/audit-logs` | `audit:read` | `?action=user.status.update`，按操作前缀筛选 |

`action` 取值：`user.status.update`、`user.roles.update`、`user.operator.update`、`role.create`、
`role.update`、`role.delete`、`manager.create`、`manager.status.update`、`manager.roles.update`、
`operator.create`、`operator.update`、`operator.delete`。

## OpenBot 资产、项目、任务、资源

全部要求 `Authorization: Bearer <accessToken>`，`owner_id` 取自 JWT `sub`；跨用户访问一律 404。

| 方法   | 路径                                    | 说明                                                                                                                                                                                                                    |
| ------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/openbot/assets/capabilities`          | 当前运行端能力矩阵（surface、transports、Skill 文件/脚本支持、限制）                                                                                                                                                    |
| GET    | `/openbot/assets/market/skills/search`  | 搜索 skills.sh 公开目录 `?q=&limit=` → `{ items: [{ id, source, skillId, name, installs, url }], query }`                                                                                                               |
| POST   | `/openbot/assets/market/skills/import`  | 一键导入 skills.sh 技能 `{ id: "owner/repo/skillId", enabled? }`（读取 GitHub SKILL.md 与附属文本文件并走统一 Skill 管线）                                                                                              |
| GET    | `/openbot/assets/market/mcp/search`     | 搜索 Official MCP Registry `?q=&limit=` → `{ items: MarketMcpItem[], query }`（含转换后的 manifest、requiresConfig 与不支持原因）                                                                                       |
| GET    | `/openbot/assets/skills`                | Skill 列表（含 manifest、status、statusMessage、runtimeCapabilities、版本等）                                                                                                                                           |
| POST   | `/openbot/assets/skills`                | 新建 `{ name, source?, config?, enabled? }`（兼容旧表单）                                                                                                                                                               |
| POST   | `/openbot/assets/skills/import`         | 导入 `{ source:{kind:'inline',content?                                                                                                                                                                                  | manifest?}\|{kind:'url',url}, enabled? }`：校验 manifest/URL 安全并同步运行时，返回状态 |
| PATCH  | `/openbot/assets/skills/:id`            | 修改（同名 409 `SKILL_NAME_TAKEN`；支持 `enabled` 启停同步与 `manifest` 替换）                                                                                                                                          |
| POST   | `/openbot/assets/skills/:id/probe`      | 探测 Skill manifest 与当前运行端物化状态，写回 status                                                                                                                                                                   |
| POST   | `/openbot/assets/skills/:id/sync`       | 重新同步 Skill 到运行时目录                                                                                                                                                                                             |
| DELETE | `/openbot/assets/skills/:id`            | 删除并清理运行时文件（204）                                                                                                                                                                                             |
| GET    | `/openbot/assets/mcp-servers`           | MCP 列表（敏感密钥只返回 `hasSecrets` / `secretKeys`，不含明文）                                                                                                                                                        |
| POST   | `/openbot/assets/mcp-servers`           | 新建 `{ name, transport: stdio\|streamable-http, config?, enabled? }`（兼容旧表单）                                                                                                                                     |
| POST   | `/openbot/assets/mcp-servers/import`    | 导入 `{ source:{kind:'inline',manifest}\|{kind:'url',url}, enabled? }`：校验、密钥加密、生成 patch 并探测；云端拒绝 stdio（400 `TRANSPORT_UNSUPPORTED_ON_SURFACE`）                                                     |
| PATCH  | `/openbot/assets/mcp-servers/:id`       | 修改（启停/配置/`manifest`/`secrets`，触发 patch 同步与必要的重探测）                                                                                                                                                   |
| POST   | `/openbot/assets/mcp-servers/:id/probe` | 手动探测 MCP（initialize + tools/list），更新 status/toolCount/lastProbeAt                                                                                                                                              |
| POST   | `/openbot/assets/mcp-servers/:id/retry` | 重新生成 patch 并重试探测                                                                                                                                                                                               |
| POST   | `/openbot/assets/mcp-servers/:id/sync`  | 重新同步 MCP patch                                                                                                                                                                                                      |
| DELETE | `/openbot/assets/mcp-servers/:id`       | 删除并重建 patch；清理失败保留记录并标记 `cleanup_failed`                                                                                                                                                               |
| GET    | `/openbot/assets/agents`                | Agents 列表                                                                                                                                                                                                             |
| POST   | `/openbot/assets/agents`                | 新建 `{ name, description?, config?, enabled? }`                                                                                                                                                                        |
| PATCH  | `/openbot/assets/agents/:id`            | 修改                                                                                                                                                                                                                    |
| DELETE | `/openbot/assets/agents/:id`            | 删除                                                                                                                                                                                                                    |
| GET    | `/openbot/providers`                    | 模型供应商列表（含模型目录：单模型上下文/输出/单价、启停与输入类型 + 推理档位回填、环境变量名与 compat，只读不回密钥）                                                                                                  |
| POST   | `/openbot/providers`                    | 新建 `{ kind, label, vendorId?, baseUrl?, apiKey?, apiKeyEnv?, compat?, model?, models?[]（条目可带 contextWindow/maxOutput/inputPrice/outputPrice/enabled/modalities）, ... }`；缺省目录用默认模型种子，默认模型恒首位 |
| PATCH  | `/openbot/providers/:id`                | 修改；`isDefault=true` 会清除其他默认项；`models` 整单替换目录，只传 `model` 改名时自动并入目录；`apiKey: null` 清除密钥                                                                                                |
| DELETE | `/openbot/providers/:id`                | 删除（204）                                                                                                                                                                                                             |
| GET    | `/openbot/providers/kinds`              | 四种供应商类型的元数据：展示名、接线协议、默认端点/模型、新手提示                                                                                                                                                       |
| GET    | `/openbot/providers/vendors`            | 厂商目录：接线协议、默认端点、密钥环境变量名、旗舰模型（含上下文/输出/推理档位），新建时一键填入                                                                                                                        |
| POST   | `/openbot/providers/test`               | 只读连通性探针 `{ kind?, baseUrl?, apiKey?, providerId? }` → `{ reachable, models[], error? }`；密钥只进不出，不落库                                                                                                    |
| GET    | `/openbot/projects`                     | 项目列表（`path` 为绝对路径，owner 内唯一）                                                                                                                                                                             |
| POST   | `/openbot/projects`                     | 新建 `{ name, path, description?, status? }`                                                                                                                                                                            |
| PATCH  | `/openbot/projects/:id`                 | 修改（目录重复 409 `PROJECT_PATH_TAKEN`）                                                                                                                                                                               |
| DELETE | `/openbot/projects/:id`                 | 删除；会话/任务/资源的 `projectId` 置空，不删除数据                                                                                                                                                                     |
| GET    | `/openbot/tasks`                        | 任务列表，可带 `?status=&projectId=`                                                                                                                                                                                    |
| POST   | `/openbot/tasks`                        | 新建 `{ title, projectId?, assigneeAgentId?, status?, priority?, description?, dueAt? }`                                                                                                                                |
| PATCH  | `/openbot/tasks/:id`                    | 修改                                                                                                                                                                                                                    |
| DELETE | `/openbot/tasks/:id`                    | 删除                                                                                                                                                                                                                    |
| GET    | `/openbot/resources`                    | 资源列表，可带 `?kind=file\|link\|note&projectId=`                                                                                                                                                                      |
| POST   | `/openbot/resources`                    | 新建 `{ name, kind?, location, projectId?, description? }`                                                                                                                                                              |
| PATCH  | `/openbot/resources/:id`                | 修改                                                                                                                                                                                                                    |
| DELETE | `/openbot/resources/:id`                | 删除                                                                                                                                                                                                                    |
| GET    | `/openbot/harness/status`               | Harness 聚合：资产计数 + 登录门探针 + 能力面；探针失败只 `degraded:true`                                                                                                                                                |
| GET    | `/openbot/webcli/status`                | WebCli_PRO 桥接状态：`enabled/daemonRunning/extensionConnected/extensionVersion/contextId/profiles/port`；云端部署返回 `enabled:false`                                                                                  |
| POST   | `/openbot/webcli/daemon/start`          | 启动本机 WebCli_PRO daemon（`127.0.0.1:19825`）；需本地运行时，未启用返回 503 `WEBCLI_DISABLED`                                                                                                                         |
| POST   | `/openbot/webcli/daemon/stop`           | 停止本机 WebCli_PRO daemon                                                                                                                                                                                              |
| POST   | `/openbot/webcli/command`               | 转发 WebCli_PRO 扩展动作 `{ action, session?, timeout?, ...参数 }` → `{ result: { ok, data, page } }`；扩展未连接返回 502 与稳定错误码                                                                                  |
| GET    | `/openbot/webcli/install-info`          | Chrome 扩展源目录、安装目录、版本与「加载已解压的扩展程序」步骤                                                                                                                                                         |
| POST   | `/openbot/webcli/install`               | 复制扩展到 `~/.hola/chrome-plugin/webcli/extension`（桌面端由 Tauri 命令复制到应用数据目录并打开 Chrome 扩展页）                                                                                                        |

- `workspaceDir`、项目 `path` 必须是绝对路径；本地模式保持宽松校验；云端必须位于当前用户个人目录
  `/workspaces/<ownerId>` 内且已登记于 `hola_workspaces`（越界 `403 WORKSPACE_PATH_OUTSIDE_PERSONAL`，
  不存在 `404 WORKSPACE_DIRECTORY_NOT_FOUND`）。
  `/hosts/ensure` 传目录时会校验存在性（400 `WORKSPACE_DIR_MISSING` / `INVALID_WORKSPACE_DIR`）。
- 附件只存路径与元数据（`{ name, path, kind, size? }`），不上传文件字节。
- 新增错误码：`SKILL_NAME_TAKEN`、`MCP_NAME_TAKEN`、`MCP_SERVER_NAME_TAKEN`、`AGENT_NAME_TAKEN`、
  `PROJECT_PATH_TAKEN`（409）；`SKILL_NOT_FOUND`、`MCP_NOT_FOUND`、`AGENT_NOT_FOUND`、
  `PROJECT_NOT_FOUND`、`TASK_NOT_FOUND`、`RESOURCE_NOT_FOUND`（404）；资产导入/校验错误
  `SKILL_FRONTMATTER_INVALID`、`SKILL_FILE_PATH_INVALID`、`SKILL_TOO_LARGE`、`MCP_MANIFEST_INVALID`、
  `MCP_TRANSPORT_INVALID`、`MCP_SERVER_NAME_INVALID`、`TRANSPORT_UNSUPPORTED_ON_SURFACE`、
  `ASSET_URL_INVALID`、`ASSET_URL_FORBIDDEN`、`ASSET_URL_FETCH_FAILED`、`ASSET_URL_TIMEOUT`、
  `ASSET_IMPORT_TOO_LARGE`（400）；`MCP_CLEANUP_FAILED`（500）；市场错误 `MARKET_QUERY_TOO_SHORT`、
  `MARKET_QUERY_TOO_LONG`、`MARKET_SKILL_ID_INVALID`（400）、`MARKET_SKILL_NOT_FOUND`（404）、
  `MARKET_RATE_LIMITED`（429）、`MARKET_UPSTREAM_FAILED`、`MARKET_UPSTREAM_TIMEOUT`（502/504）。
- WebCLI 桥接相关环境变量：`WEBCLI_ENABLED`（默认仅 development / SQLite / 带 `COLAX_RUNTIME_ROOT`
  的桌面本地运行时开启）、`WEBCLI_DAEMON_PORT`（默认 19825，扩展端硬编码）、`WEBCLI_PRO_ROOT`、
  `WEBCLI_INSTALL_DIR`。桌面端 `pnpm build:desktop` 会把 `packages/chrome-plugin/webcli` 复制到
  `runtime/chrome-plugin/webcli`；SDK 对话通过 `@colax/hola-webcli` 插件向 Agent 暴露
  `webcli_status` / `webcli_command` / `webcli_cli` 三个工具。
- 第三方模型一律走“供应商”接入：`custom` 类型填 OpenAI 兼容网关的 `/v1` 地址
  （OpenRouter、硅基流动、月之暗面、Ollama、vLLM 等），保存前先用
  `POST /openbot/providers/test` 验证连通并点选模型；Anthropic 官方请选
  `anthropic` 类型（原生 Messages 协议），中转站请选 `custom` 类型。
  一个供应商可挂多个模型（`models` 目录，`position` 排序），会话用哪个在
  会话的 `providerKind/model` 里选；密钥解析顺序为存储密钥 > `apiKeyEnv` 环境
  变量 > 部署默认，`apiKey: null` 清除存储密钥后自动回退到环境变量。
  密钥 AES-256-GCM 加密存储，接口只写不读。
- 网关通但请求被拒（多为请求形状与 OpenAI 不一致）时，给供应商配 `compat`：
  只认 `maxTokensField`（`max_tokens` | `max_completion_tokens`）、
  `supportsDeveloperRole`（布尔）、`thinkingFormat`（字符串，如 `deepseek`），
  随 patch 写入 `llm-pi-ai` 路由段。

## Hola 内嵌 AI 对话

会话页直接渲染对话，不跳转 Harness Web。Server 为每个会话按需拉起 `dsh --profile sdk`，
用换行分帧 JSON-RPC 驱动，并把事件转成 SSE 返回浏览器；聊天记录写入 `hola_session_events`
（`chat/user` / `chat/assistant`）。

| 方法 | 路径                                    | 说明                                                                                   |
| ---- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| GET  | `/openbot/chat/sessions/:id/messages`   | 读取会话聊天记录（user/assistant/reasoning/tool/stop/error，按 seq 升序；含 ISO 时间） |
| GET  | `/openbot/chat/sessions/:id/live`       | 运行中会话的实时进度快照；空闲时 `live` 为 `null`                                      |
| POST | `/openbot/chat/sessions/:id/messages`   | 发送 `{ text }`，返回 `text/event-stream`                                              |
| POST | `/openbot/chat/sessions/:id/stop`       | 停止当前 turn（仅本人，空闲幂等 2xx）                                                  |
| POST | `/openbot/chat/sessions/:id/regenerate` | 用最后一条用户消息重新生成，不重复插入用户消息                                         |

SSE 每帧为 `data: {"type": ...}`：

| type              | 载荷                                  | 说明                                         |
| ----------------- | ------------------------------------- | -------------------------------------------- |
| `status`          | `{ status: starting\|running\|idle }` | 运行时状态                                   |
| `assistant-delta` | `{ text }`                            | 助手正文增量（Host 瞬态帧，边生成边显示）    |
| `assistant`       | `{ text }`                            | 一条助手消息（Harness 的 assistant/message） |
| `reasoning-delta` | `{ text }`                            | 思考过程增量（命中推理模型时先于正文出现）   |
| `reasoning`       | `{ text }`                            | 一条完整思考消息                             |
| `tool-call`       | `{ callId, name, arguments }`         | 开始调用工具                                 |
| `tool-result`     | `{ callId, output, isError }`         | 工具返回                                     |
| `error`           | `{ code, message }`                   | 本轮失败；message 已中文化                   |
| `stopped`         | —                                     | 用户停止；已落库内容保留                     |
| `done`            | —                                     | 本轮结束                                     |

- 增量来源：SDK 协议只回持久 `session.event`（整段消息在 attempt 结束后才到）。仓库内的
  `chat-stream-bridge` Host 插件订阅 `agent/assistant-stream`，把 `text-delta` / `reasoning-delta`
  以标记行写到 stderr；Server 解析后转成 `assistant-delta` / `reasoning-delta`，最终持久消息到达时
  用全文收口，避免重复。

- 未配置可用供应商/模型/密钥时，`POST messages` 与 `regenerate` 直接返回 400 `CHAT_MODEL_UNCONFIGURED`，不启动 SDK；前端同时禁用发送并引导到「设置 → 供应商」。
- 回合超时是**空闲超时**而非整轮总时长：模型输出、工具调用/结果、思考增量以及 DSH 内部事件
  （如 `compaction/*`、`step/start`、`llm/retry`）等任何活动都会重置
  `OPENBOT_CHAT_TIMEOUT_SECONDS`（默认 180 秒）。真正空闲超时后会关闭该会话的 SDK 子进程并落库
  `chat/error`（`CHAT_TIMEOUT`），下一轮自动重新拉起并 `session/resume` 恢复上下文。`CHAT_TIMEOUT`
  是**可继续的暂停态**：前端用中性卡片展示“本轮已暂停，当前进度已保留”并提供「继续完成」按钮，
  不弹出红色错误横幅、不在会话列表标红“异常”。

聊天错误码：

| code                      | HTTP/帧     | 含义                                                                                                     |
| ------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| `CHAT_MODEL_UNCONFIGURED` | 400 / error | 没有可用供应商或密钥                                                                                     |
| `CHAT_MODEL_UNROUTABLE`   | error       | 模型路由或模型名不可用                                                                                   |
| `CHAT_AUTH_FAILED`        | error       | 密钥无效或过期（401）                                                                                    |
| `CHAT_PERMISSION_DENIED`  | error       | 无权限（403）                                                                                            |
| `CHAT_RATE_LIMITED`       | error       | 限流（429）                                                                                              |
| `CHAT_NETWORK`            | error       | 网络/连接失败                                                                                            |
| `CHAT_TIMEOUT`            | error       | 连续无模型/工具活动超过 `OPENBOT_CHAT_TIMEOUT_SECONDS`（空闲超时）；按“已暂停”中性展示并提供「继续完成」 |
| `CHAT_FAILED`             | error       | 其他未知错误，中文兜底                                                                                   |

- 模型路由：用户配置了默认/最高优先级供应商时优先使用 `/openbot/providers` 中的
  `baseUrl`、`model`、上下文、最大输出与推理档位；没有供应商时回退到
  `OPENBOT_CHAT_PROVIDER` / `OPENBOT_CHAT_MODEL`（默认 `deepseek-official` / `deepseek-flash`），
  密钥走 `DEEPSEEK_API_KEY`。
- 供应商 API Key 以 AES-256-GCM 加密后存入 `ai_providers.api_key_cipher`（密钥来自
  `PROVIDER_SECRET_KEY`，未配置时复用 `JWT_SECRET`），接口只写不读。
- 未填写端点/模型时，服务端按类型补齐：`deepseek` → `https://api.deepseek.com/v1` +
  `deepseek-chat`，`openai` → `https://api.openai.com/v1` + `gpt-4o-mini`；`custom` 不补。
- 会话可通过 `providerKind` + `model` 覆盖供应商/模型；切换后下一条消息会重启运行时。
- 会话 `workspaceDir` 是运行时 cwd；修改后下一条消息会重启该会话的运行时。
- 审批请求默认拒绝、工具提问默认取消，避免无 UI 时挂死；这是当前单轮对话的安全默认值。

## Hub 官方验证平台（v0.73.0）

前缀 `/hub`（完整规则与校验口径见 `docs/prd/v0.73.0_Hub管理平台.md`）。匿名可读 `published` 目录与需求池；用户写操作用 `user` JWT（或父域 `colax.auth.v1` Cookie 经同源反代），管理审核用 `manager` JWT，**两种令牌禁止混用**。全部写操作写 `core_audit_logs`，归属永远取 JWT `sub`。

| 方法                        | 路径                                                               | 鉴权        | 说明                                                                                      |
| --------------------------- | ------------------------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------- |
| GET                         | `/hub/assets`                                                      | 可选        | `kind`/`q`/`category`/`tag`/`surface`/`sort`/`mine`/`page`/`pageSize`；匿名仅 `published` |
| GET                         | `/hub/assets/:id`                                                  | 可选        | 资产详情、版本历史与脱敏 manifest；非公开仅作者/管理员可读                                |
| POST                        | `/hub/assets`                                                      | user        | 创建草稿（10 次/分）；校验 manifest、密钥占位符、语义化版本与 https 私网拦截              |
| PATCH / DELETE              | `/hub/assets/:id`                                                  | 作者        | 编辑草稿/驳回资产或删除未发布资产                                                         |
| POST                        | `/hub/assets/:id/submit`                                           | 作者        | `draft`/`rejected` → `pending_review`（10 次/分）                                         |
| POST                        | `/hub/assets/:id/versions`                                         | 作者        | 已发布资产发布严格更高的新版本并重新送审                                                  |
| POST                        | `/hub/assets/:id/install`                                          | user        | 一键安装到个人 `hola_*`，重复安装幂等（30 次/分）                                         |
| GET                         | `/hub/installations`                                               | user        | 我的安装与 `updateAvailable` 提示                                                         |
| POST / DELETE               | `/hub/installations/:id`                                           | user        | 升级（`keep_local`/`overwrite`）或卸载；累计安装量不自减                                  |
| GET / POST                  | `/hub/requirements`                                                | 可选 / user | 需求看板与提交                                                                            |
| POST                        | `/hub/requirements/:id/vote`                                       | user        | 幂等切换投票（60 次/分）                                                                  |
| GET / POST                  | `/hub/requirements/:id/comments`                                   | 可选 / user | 评论读取与发表（60 次/分）                                                                |
| GET                         | `/hub/admin/reviews`                                               | manager     | 待审/历史审核列表                                                                         |
| POST                        | `/hub/admin/reviews/:assetId`                                      | manager     | `approve`/`reject`，驳回意见必填；通过可设 `verificationLevel`                            |
| POST                        | `/hub/admin/assets/:id/deprecate`                                  | manager     | 下架资产，停止新安装与升级提示                                                            |
| PATCH / DELETE              | `/hub/admin/requirements/:id`                                      | manager     | 状态流转、分诊与 `prd_ref` 关联；`declined` 必须填原因                                    |
| GET / POST / PATCH / DELETE | `/hub/templates`、`/hub/templates/:id`、`/hub/templates/:id/start` | user        | 四场景模版、自定义模版与一键起会话并装配资产                                              |

稳定错误码：`HUB_ASSET_NAME_TAKEN`、`HUB_SECRET_PLAINTEXT`、`HUB_URL_FORBIDDEN`、`HUB_VERSION_NOT_INCREASING`、`HUB_ASSET_NOT_FOUND`、`HUB_INSTALL_UNSUPPORTED_SURFACE`、`HUB_REVIEW_COMMENT_REQUIRED`、`HUB_REQUIREMENT_REASON_REQUIRED`、`HUB_STATUS_INVALID`。

## 健康检查

| 方法 | 路径       | 说明                                                              |
| ---- | ---------- | ----------------------------------------------------------------- |
| GET  | `/healthz` | 进程存活                                                          |
| GET  | `/readyz`  | 数据库 / Redis 就绪；DB 不可用返回 503，Redis 不可用为 `degraded` |

## 角色与权限（种子数据）

| 角色          | 作用域 | 权限                                                                                              |
| ------------- | ------ | ------------------------------------------------------------------------------------------------- |
| `user`        | 产品端 | `session:read`、`session:create`、`session:delete`、`provider:manage`、`extension:manage`         |
| `super_admin` | 管理端 | 全部权限                                                                                          |
| `admin`       | 管理端 | `user:*`、`role:*`、`manager:*`、`audit:read`、`provider:read`、`hola:session:read`、`operator:*` |
| `operator`    | 管理端 | `user:read`、`audit:read`、`hola:session:read`、`operator:read`                                   |

## 错误码

| code                        | HTTP    | 含义                               |
| --------------------------- | ------- | ---------------------------------- |
| `VALIDATION_ERROR`          | 400     | 请求体校验失败（`details.issues`） |
| `INVALID_CREDENTIALS`       | 401     | 邮箱或密码错误                     |
| `INVALID_TOKEN`             | 401     | 访问令牌无效/过期                  |
| `INVALID_REFRESH_TOKEN`     | 401     | 刷新令牌无效、过期或已使用         |
| `ACCOUNT_DISABLED`          | 403     | 账号被禁用                         |
| `EMAIL_NOT_VERIFIED`        | 403     | 邮箱未校验，禁止密码登录           |
| `MISSING_PERMISSION`        | 403     | 缺少权限                           |
| `INVALID_VERIFICATION_CODE` | 400     | 6 位码或链接 token 错误            |
| `VERIFICATION_EXPIRED`      | 400/429 | 校验码过期、已消费或失败次数超限   |
| `VERIFICATION_RATE_LIMITED` | 429     | 重发冷却或每小时次数超限           |
| `MAIL_NOT_CONFIGURED`       | 503     | 生产环境未配置邮件投递渠道         |
| `OAUTH_PROVIDER_DISABLED`   | 400/403 | 未配置 Google/GitHub OAuth 凭据    |
| `OAUTH_STATE_INVALID`       | 400     | OAuth state/票据无效、过期或已使用 |
| `OAUTH_EMAIL_UNVERIFIED`    | 403     | 第三方账号邮箱未验证               |
| `OAUTH_ALREADY_BOUND`       | 409     | 第三方身份或 provider 已绑定       |
| `LAST_LOGIN_METHOD`         | 400     | 不允许解绑最后一个登录方式         |
| `EMAIL_TAKEN`               | 409     | 邮箱已注册                         |
| `USER_NOT_FOUND`            | 404     | 注册用户不存在                     |
| `MANAGER_NOT_FOUND`         | 404     | 管理员不存在                       |
| `ROLE_NOT_FOUND`            | 400     | 角色标识不存在                     |
| `PERMISSION_NOT_FOUND`      | 400     | 权限码不存在                       |
| `ROLE_SCOPE_MISMATCH`       | 400     | 角色不能分配给该类主体             |
| `ROLE_EXISTS`               | 409     | 角色标识已存在                     |
| `ROLE_BUILTIN_READONLY`     | 409     | 内置角色不可修改/删除              |
| `ROLE_IN_USE`               | 409     | 角色仍被分配，不可删除             |
| `OPERATOR_CODE_TAKEN`       | 409     | 运营商编码已存在                   |
| `OPERATOR_NOT_FOUND`        | 404     | 运营商不存在                       |
| `SESSION_NOT_FOUND`         | 404     | 管理端查询的会话不存在             |
| `RATE_LIMITED`              | 429     | 触发限流                           |

## 本地版本（SQLite）接口差异（v0.62.0）

- Server 以 `STORAGE_DRIVER=sqlite` 启动时，业务接口路径与云版本保持一致，数据写入本地 SQLite。
- `POST /auth/register`、`/auth/login`、`/auth/refresh`、`/auth/logout` 一律返回：

```json
{
  "error": {
    "code": "CLOUD_AUTH_ONLY",
    "message": "本地版本不提供本地注册或登录，请通过云端认证接口完成注册与登录"
  }
}
```

前端在本地模式下仍把上述认证请求发往 `platform.cloudApiBase`（云端 Server）。

- 本地 `getUserProfile (GET /me)` 与其他需要鉴权的接口使用 `Authorization: Bearer <cloud accessToken>`；
  本地 Server 向 `CLOUD_API_BASE/me` 校验 token 并把云端用户映射到本地 `users` 行，token 失效返回 `401 INVALID_TOKEN`；
  云端认证不可达返回 `503 CLOUD_AUTH_UNAVAILABLE`，云端地址未配置返回 `503 CLOUD_AUTH_REQUIRED`。
