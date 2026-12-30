# 存储驱动与初始化/迁移

## 1. 三种存储对比

| 维度         | MySQL                                          | 本地 SQLite                                               | Cloudflare D1                                                                       |
| ------------ | ---------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 使用场景     | 云端 Server、测试环境                          | Hola 桌面本地模式                                         | Cloudflare API Worker                                                               |
| 选择开关     | `STORAGE_DRIVER=mysql`（默认）                 | `STORAGE_DRIVER=sqlite`                                   | `STORAGE_DRIVER=d1`                                                                 |
| 连接实现     | `mysql2/promise` 连接池 + `drizzle-orm/mysql2` | `node:sqlite` `DatabaseSync` + `drizzle-orm/sqlite-proxy` | D1 binding `DB` + `drizzle-orm/sqlite-proxy`（`worker/d1-client.ts`）               |
| Schema 文件  | `schema.mysql.ts`                              | `schema.sqlite.ts` + `sqlite-schema.ts`                   | `sqlite-schema.ts` → `d1/schema.sql`                                                |
| 时间类型     | `timestamp` / `timestamp(3)` / `datetime(3)`   | `integer` epoch 毫秒                                      | `integer` epoch 毫秒                                                                |
| 布尔类型     | `boolean`（`tinyint(1)`）                      | `integer` `0/1`                                           | `integer` `0/1`                                                                     |
| JSON         | 原生 `json`                                    | `text`（Drizzle `mode: 'json'`）                          | `text`（Drizzle `mode: 'json'`）                                                    |
| 枚举         | 数据库 `enum`                                  | `text` + union 类型                                       | `text` + union 类型                                                                 |
| `updated_at` | `ON UPDATE CURRENT_TIMESTAMP`                  | 触发器 `trg_*_updated_at`                                 | 触发器 `trg_*_updated_at`                                                           |
| DSH 表       | 有（MySQL 插件创建）                           | 有（SQLite 插件创建）                                     | **无**                                                                              |
| RBAC seed    | `seed.ts`：role/permission upsert + 默认管理员 | 启动时 `seedDatabase()`                                   | `d1/seed.sql`（幂等 `INSERT OR IGNORE`）                                            |
| 文件/终端    | 本机文件系统与子进程                           | 本机文件系统与子进程                                      | 目录元数据存 `hola_workspaces`；文件浏览/终端返回 400 `WORKSPACE_CLOUD_UNSUPPORTED` |
| 对话运行时   | `dsh --profile sdk` 子进程                     | 桌面随包 `dsh` sidecar                                    | `worker/edge-chat.ts` 直连模型 API                                                  |

## 2. 初始化与 Seed

### 2.1 MySQL（开发 / 生产）

```sh
pnpm infra:up                              # MySQL 8.4 + Redis 7
pnpm --filter @colax/server db:seed        # 执行 drizzle 迁移 0000–0017 + seed
```

- 迁移文件：`apps/server/drizzle/0000_*.sql` – `0014_*.sql`，由 `pnpm db:generate` 生成。
- 种子数据（`seed.ts`）：
  - 4 个角色：`user`、`super_admin`、`admin`、`operator`
  - 16 个权限点
  - 角色-权限映射（`core_role_permissions`）
  - 默认管理员（`SEED_MANAGER_EMAIL` / `SEED_MANAGER_PASSWORD`，已存在则跳过）
- 幂等性：角色/权限/角色权限使用 upsert；默认管理员只在不存在时创建。

### 2.2 桌面本地 SQLite

- `client.ts` 启动时创建 `DatabaseSync(path)`，设置 `WAL`、`foreign_keys=ON`、`busy_timeout=5000`，执行 `SQLITE_SCHEMA_STATEMENTS`（内嵌的 26 张表 + 索引 + 触发器）。
- `index.ts` 在 SQLite 模式下启动前自动调用 `seedDatabase()`（SQLite 分支使用 `sqliteRun` 执行 `INSERT OR IGNORE`/upsert）。
- 本地库不保存云端账号密码（`core_users.password_hash=''`），不保存管理端活动数据；认证时向 `${CLOUD_API_BASE}/me` 校验云端 token 并把云端账号映射为本地 `core_users` + `core_user_roles`。
- `dsh_sessions` / `dsh_session_events` 由 `@colax/session-persistence-sqlite` 在挂载时在同一 SQLite 文件内创建。
- 旧版本本地库启动时先执行 `sqlite-legacy-migration.ts` 将 18 张旧表名迁移至 scope 命名（如 `users → core_users`、`openbot_projects → hola_projects`），保留数据并替换旧索引/触发器。

### 2.3 Cloudflare D1

```sh
pnpm --filter @colax/server d1:schema      # 生成 apps/server/d1/schema.sql
pnpm exec wrangler d1 create colax-cloud   # 已创建：4fd3c0f2-fd31-4348-9140-837e5c3865bf
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/schema.sql
pnpm exec wrangler d1 execute colax-cloud --remote --file=apps/server/d1/seed.sql
```

- `d1/schema.sql` 由 `apps/server/scripts/dump-d1-schema.ts` 从 `SQLITE_SCHEMA_STATEMENTS` 导出，共 **72 条语句**：26 张表、32 个索引/唯一索引、14 个 `updated_at` 触发器。
- `d1/seed.sql` 与 `seed.ts` 的 RBAC 角色/权限/映射保持一致，使用 `INSERT OR IGNORE` 保证幂等。
- 数据迁移脚本：`apps/server/scripts/export-d1-data.ts`，按外键顺序将 MySQL 表转换为 D1/SQLite 兼容 INSERT SQL：
  - `DATETIME/TIMESTAMP → epoch 毫秒`
  - `JSON → SQLite TEXT`
  - `Buffer/Uint8Array → X'hex'`
  - 导出表：除 `core_refresh_tokens` 外的 25 张产品表（`__drizzle_migrations`、`dsh_sessions`、`dsh_session_events`、`core_refresh_tokens` 均不导出）。
  - 迁移注意：`seed.sql` 已写入 `core_roles` / `core_permissions` / `core_role_permissions`，全量导入前需先导入数据或过滤这三张冲突表；`core_refresh_tokens` 不迁移，用户重新登录即可。

## 3. 驱动实现差异

### 3.1 `client.ts`（Node）

- `STORAGE_DRIVER=sqlite`：`isSqliteStorage=true`，`drizzle-orm/sqlite-proxy` 回调同步调用 `node:sqlite`；同时提供 `sqliteRun` 供 seed/auth-guard 使用。
- `STORAGE_DRIVER=mysql`：`mysql2` 连接池；`queryRows` 将 `pool.query` 结果标准化为对象数组。
- `isSqliteDialect` 同时覆盖 `sqlite` 与 `d1`，业务 SQL 中需要区分 SQLite 语法的分支（如 `CAST(... AS TEXT) LIKE`）统一走 SQLite 方言。

### 3.2 `worker/d1-client.ts`（Cloudflare）

- 通过 Worker 全局 `globalThis.colaxD1Binding`（入口在每次请求前注入）获取 `env.DB`。
- 使用 D1 `prepared.raw()` 返回**按列顺序的数组行**，避免 JOIN 中同名列（如 `hola_sessions.status`、`core_users.status`）被 JS 对象键覆盖导致字段错位；无 `raw()` 时回退 `Object.values`。
- 显式事务控制语句（`begin/commit/rollback/savepoint/release`）在回调中被忽略，Drizzle `transaction()` 回调按顺序执行（D1 单条语句自动提交，无跨 await 事务）。
- 原始查询 `queryRows` 使用 `prepare(text).bind(...).all()` 返回对象行。
- 不支持 `sqliteRun`（同步写入）；该函数在 D1 下调用会抛错。
- 密码新哈希使用 WebCrypto `PBKDF2-SHA256`（`$pbkdf2-sha256$i=100000$...`，避免 Worker 资源超限）；存量 Argon2id 校验由 `worker/shims/argon2.ts` 用 `hash-wasm`（WASM）完成，登录成功后自动重哈希；Redis 使用 `worker/shims/ioredis.ts` 内存 stub，限流回退进程内计数。
- 云端目录能力由 `hola_workspaces` 持久化个人目录、工作目录与会话默认目录；路径限制在 `/workspaces/<ownerId>` 内以保证用户隔离。

## 4. 敏感字段与数据保护

| 字段                                                        | 保护方式                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `core_users.password_hash` / `admin_managers.password_hash` | 新哈希为 PBKDF2-SHA256（WebCrypto / Node 通用）；存量 Argon2id 仍可校验并在登录后自动重哈希              |
| `core_refresh_tokens.token_hash`                            | SHA-256(token)，不存明文 token                                                                           |
| `hola_ai_providers.api_key_cipher`                          | AES-256-GCM 加密（`v1:<iv>:<tag>:<data>`），密钥由 `JWT_SECRET` 或 `PROVIDER_SECRET_KEY` 经 SHA-256 派生 |
| `hola_session_files.content`                                | base64 存库，按会话归属鉴权后返回二进制                                                                  |
| `core_audit_logs.metadata`                                  | 管理端操作摘要，不存密钥/密码                                                                            |

## 5. 线上 D1 与 MySQL 的差异补充

- 线上 D1 由 `colax-api` Worker 访问；`api.colamuse.com` 与 `hola.colamuse.com/colax-api`、`manager.colamuse.com/colax-api` 共用同一 Worker。
- D1 不含 `dsh_sessions` / `dsh_session_events`；`syncHarnessSessions()` 对缺失表静默降级。
- 线上数据迁移是一次性快照：迁移后 MySQL 的新增数据不会自动同步到 D1，反之亦然。
- 详见 [09-online-d1-state.md](./09-online-d1-state.md) 的当前线上行数快照。

## 6. 常见注意事项

1. **不要直接改 `schema.ts` 而不改驱动 schema**：MySQL 与 SQLite 两份 schema 必须保持表/列一致；SQLite 内嵌 SQL 由 `drizzle.sqlite.config.ts` / `sqlite-schema.ts` 维护，D1 schema 由脚本从 `SQLITE_SCHEMA_STATEMENTS` 导出。
2. **SQLite/D1 的 JSON 列**通过 Drizzle `mode: 'json'` 自动序列化/反序列化；手写原始 SQL 时需显式 `JSON.stringify`。
3. **MySQL 的 `onDuplicateKeyUpdate` 不能在 SQLite/D1 使用**；需要幂等 upsert 时按驱动分支（本地/D1 使用 `INSERT ... ON CONFLICT` 或 `INSERT OR IGNORE`）。
4. **D1 中 `updated_at` 触发器**负责更新修改时间；直接写原始 SQL 时注意触发器仍生效。
5. **本地 SQLite 的 `.dsh/` 与 `hola.sqlite` 为机器本地数据**，已加入 `.gitignore`，不要提交。
