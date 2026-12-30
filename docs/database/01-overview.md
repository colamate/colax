# 数据架构与总览

## 1. 运行形态与存储边界

```mermaid
flowchart LR
  subgraph Browser["浏览器"]
    HolaWeb["Hola Web\n(hola.colamuse.com)"]
    ManagerWeb["Alpha Admin\n(manager.colamuse.com)"]
  end

  subgraph Desktop["Hola 桌面端 (Tauri)"]
    CloudMode["云模式"]
    LocalMode["本地模式"]
    LocalServer["随包 Server sidecar"]
    LocalDB[("local-data/hola.sqlite\n25 产品表 + 2 DSH 表")]
    LocalMode --> LocalServer --> LocalDB
  end

  subgraph Edge["Cloudflare"]
    HolaWorker["colax-hola Worker\n静态资源 + /colax-api 反代"]
    ManagerWorker["colax-manager Worker\n静态资源 + /colax-api 反代"]
    ApiWorker["colax-api Worker\nFastify-lite 路由 + 边缘对话"]
    D1[("D1 colax-cloud\n26 张产品表")]
    HolaWorker --> ApiWorker
    ManagerWorker --> ApiWorker
    ApiWorker --> D1
  end

  subgraph CloudOrigin["云端原有形态 (Node Server)"]
    Fastify["apps/server Fastify\n业务路由 + 每用户 Host 启动器"]
    MySQL[("MySQL 8\n25 产品表 + 2 DSH 表\n+ __drizzle_migrations")]
    Hosts["每用户 dsh Host 进程"]
    Fastify --> MySQL
    Fastify --> Hosts
    Hosts --> MySQL
  end

  HolaWeb --> HolaWorker
  ManagerWeb --> ManagerWorker
  CloudMode --> ApiWorker
  CloudMode -. 自建部署 .-> Fastify
```

- **云端 MySQL**：`apps/server` 直接使用 `mysql2` + Drizzle，`STORAGE_DRIVER=mysql`。
- **桌面本地 SQLite**：同一 Server 代码以 `STORAGE_DRIVER=sqlite` 运行，单文件 `hola.sqlite` 同时存产品表和 DSH 表。
- **Cloudflare D1**：`apps/server/worker/*` 复用业务路由与服务，`STORAGE_DRIVER=d1`，通过 `worker/d1-client.ts` 使用 Drizzle `sqlite-proxy` 适配 D1。
- **Harness 日志层**：MySQL 由 `@colax/session-persistence-mysql`、桌面 SQLite 由 `@colax/session-persistence-sqlite` 在挂载时自建 `dsh_sessions` / `dsh_session_events`；D1 边缘运行时不含该层。

## 2. 分层数据访问链路

```mermaid
flowchart TD
  Route["biz/**/*.routes.ts\n参数校验 / 鉴权 / HTTP 错误出口"]
  Service["widgets/**/*.service.ts\n领域规则 / 事务 / 归属过滤"]
  SchemaFacade["common/database/schema.ts\n按 STORAGE_DRIVER 选择 schema.mysql / schema.sqlite"]
  SchemaMySQL["schema.mysql.ts\n26 张表 + relations"]
  SchemaSQLite["schema.sqlite.ts\n26 张表 + triggers"]
  Client["common/database/client.ts\nMySQL pool / node:sqlite / sqlite-proxy"]
  D1Client["worker/d1-client.ts\nD1 binding + raw() 数组行映射"]
  DB[("MySQL / SQLite / D1")]

  Route --> Service --> SchemaFacade
  SchemaFacade --> SchemaMySQL
  SchemaFacade --> SchemaSQLite
  Service --> Client
  Service -. Worker 构建 alias .-> D1Client
  Client --> DB
  D1Client --> DB
```

关键约束：

1. 路由层只做校验、鉴权、编排与错误出口；重逻辑和 SQL 在 `widgets/`。
2. `schema.ts` 通过 `pick()` 暴露统一的 `core_users`、`holaSessions` 等表对象，业务服务不直接感知驱动。
3. `client.ts` 在 Node 下按 `STORAGE_DRIVER` 创建 MySQL 连接池或 `node:sqlite`；Worker 构建中通过 Wrangler `alias` 替换为 `worker/d1-client.ts`。
4. `worker/d1-client.ts` 使用 D1 `prepared.raw()` 保留列顺序，避免 JOIN 同名列被对象键覆盖。

## 3. 核心数据流

### 3.1 登录与令牌刷新

```mermaid
sequenceDiagram
  participant C as 浏览器 / 客户端
  participant A as auth.routes.ts
  participant S as auth.service.ts
  participant T as core_users / admin_managers
  participant R as core_refresh_tokens
  C->>A: POST /auth/login 或 /manager/auth/login
  A->>S: loginUser / loginManager
  S->>T: 按 email 查询 + PBKDF2 校验（兼容存量 Argon2id）
  S->>R: 写入 SHA-256(token) + 过期时间
  S-->>C: accessToken(JWT) + refreshToken
  C->>A: POST /auth/refresh
  A->>S: refreshSession
  S->>R: 校验 hash / expires / revoked
  S->>R: 旧 token 撤销，签发新 token（一次性轮换）
```

### 3.2 创建会话与对话事件

```mermaid
sequenceDiagram
  participant U as Hola 前端
  participant SR as session.routes.ts
  participant SS as session.service.ts
  participant CS as chat.service.ts / edge-chat.ts
  participant S as hola_sessions
  participant E as hola_session_events
  U->>SR: POST /sessions
  SR->>SS: createSession(ownerId, draft)
  SS->>S: INSERT（owner_id=JWT.sub，默认标题「新对话」）
  U->>CS: POST /openbot/chat/sessions/:id/messages
  CS->>E: append chat/user（seq 连续递增）
  CS-->>U: SSE status / assistant-delta / assistant / done
  CS->>E: append chat/assistant / reasoning / tool-* / error / stop
```

- 会话的归属校验全部通过 `owner_id = JWT.sub` 完成；他人的会话返回 404。
- `hola_session_events` 以 `(session_id, seq)` 唯一索引保证同一会话内事件顺序；MySQL 时间列为 `timestamp(3)` 毫秒精度。
- 边缘 Worker 对话（`worker/edge-chat.ts`）直连模型 API，不再创建 `dsh_sessions`，但沿用同一 `hola_session_events` 协议。

### 3.3 文件上传与读取

```mermaid
sequenceDiagram
  participant U as Hola 前端
  participant R as session.routes.ts
  participant F as session.files.ts
  participant DB as hola_session_files
  U->>R: POST /sessions/:id/files（base64）
  R->>F: saveSessionFile
  F->>DB: INSERT content(base64) + size + mime_type
  U->>R: GET /sessions/:id/files/:fileId/content
  R->>F: readSessionFile（校验 session owner）
  F->>DB: SELECT content
  F-->>U: 解码后的二进制响应
```

### 3.4 供应商密钥与模型路由

```mermaid
sequenceDiagram
  participant U as Hola 前端
  participant R as providers.routes.ts
  participant P as providers.service.ts
  participant DB as hola_ai_providers / hola_ai_provider_models
  U->>R: POST /openbot/providers（含 apiKey 明文，仅写）
  R->>P: createProvider
  P->>P: AES-256-GCM 加密为 v1:iv:tag:data
  P->>DB: 保存 api_key_cipher + 供应商设置 + 模型目录
  U->>R: GET /openbot/providers
  R-->>U: 只返回 hasApiKey，不回传密文或明文
```

### 3.5 管理端跨用户查询

- 管理端会话日志（`/manager/hola/sessions`）通过 `hola_sessions JOIN core_users LEFT JOIN core_operators` 聚合，再按 `session_id` 统计 `hola_session_events` 中的 `chat/user` / `chat/assistant` 数量。
- 管理端仪表盘（`/manager/hola/sessions/dashboard`、`/manager/hola/core_operators/dashboard`）读取 `core_users`、`core_operators`、`hola_sessions`、`hola_session_events`、`hola_automations` 等做时间分桶聚合。
- 管理端对用户/管理员/角色/运营商的写操作会写入 `core_audit_logs`。

## 4. 初始化与种子

| 环境        | 初始化命令                                                                               | 说明                                                               |
| ----------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| MySQL       | `pnpm --filter @colax/server db:seed`                                                    | drizzle 迁移 0000–0017 + seed 4 角色 / 16 权限 / 默认 admin 管理员 |
| 本地 SQLite | Server 启动时自动执行 `SQLITE_SCHEMA_STATEMENTS` + `seedDatabase()`                      | 同一进程内幂等建表与 RBAC 种子                                     |
| D1          | `wrangler d1 execute colax-cloud --remote --file=apps/server/d1/schema.sql` + `seed.sql` | schema 由 `scripts/dump-d1-schema.ts` 从 `sqlite-schema.ts` 导出   |

seed 默认角色：

- `user`（注册用户）：`session:read/create/delete`、`provider:manage`、`extension:manage`
- `admin` / `operator`：管理端日常/只读权限
- `super_admin`：管理端全部权限

## 5. 安全与隔离不变量

1. **产品会话归属**：`hola_sessions.owner_id = JWT.sub`；所有会话、事件、文件、附件查询先按 owner 校验，他人资源返回 404。
2. **管理端与产品端隔离**：`admin_managers` 与 `core_users` 是两套账号表；JWT audience 区分 `user` / `manager`，不能混用；Manager 登录态存自己的 `colax.manager.session.v1`。
3. **Harness 层隔离**：DSH 无多用户模式，因此每个登录用户一个独立 `dsh web` 进程 + 独立 `DSH_HOME`；MySQL 中通过 `COLAX_USER_SCOPE` 写入 `dsh_sessions.user_id`，所有查询带 `user_id` 条件。
4. **密钥保护**：`core_users.password_hash` / `admin_managers.password_hash` 存 PBKDF2-SHA256 哈希（`$pbkdf2-sha256$i=100000$...`），存量 Argon2id 兼容校验并在登录成功后重哈希；`core_refresh_tokens` 只存 SHA-256 哈希；`hola_ai_providers.api_key_cipher` 存 AES-256-GCM 密文，响应永不返回。
5. **软删除**：`hola_sessions.deleted_at` 只打标记并清理托管工作区，不物理删除会话行；读取默认过滤 `deleted_at IS NULL`。
