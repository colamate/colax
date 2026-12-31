# 数据库文档总览（docs/database）

本目录是 CodeX / Hola / Manager 数据层的统一说明，覆盖：

- **26 张 Drizzle 产品表**（MySQL / 本地 SQLite / Cloudflare D1 共用同一套逻辑模型）
- **2 张 Harness 日志表**（`dsh_sessions` / `dsh_session_events`，由持久化插件自建）
- **三种存储驱动**（MySQL、桌面本地 SQLite、Cloudflare D1）的差异、初始化与迁移
- **表 ↔ 模块 / 路由 / API / 前端页面**的对应关系
- **线上 Cloudflare D1 当前状态**快照

## 文档导航

| 文档                                             | 内容                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| [00-naming-standard.md](./00-naming-standard.md) | 数据表命名规范（待评审稿）：Scope 前缀、归属矩阵、目标名与分阶段迁移 |
| [01-overview.md](./01-overview.md)               | 存储拓扑、分层数据访问链路、核心数据流                               |
| [02-er-diagrams.md](./02-er-diagrams.md)         | 全局与分域 Mermaid ER 图、关系/级联说明                              |
| [03-tables.md](./03-tables.md)                   | 26 张 Drizzle 产品表逐表字典（字段、索引、FK、代码归属）             |
| [04-dsh-tables.md](./04-dsh-tables.md)           | `dsh_sessions` / `dsh_session_events` 与产品会话的映射               |
| [05-module-mapping.md](./05-module-mapping.md)   | 表 ↔ service / route / 前端页面 / API 对应矩阵                       |
| [06-session-events.md](./06-session-events.md)   | `hola_session_events` 事件类型、payload 与投影规则                   |
| [07-storage-drivers.md](./07-storage-drivers.md) | MySQL / SQLite / D1 差异、seed、数据导出                             |
| [08-migrations.md](./08-migrations.md)           | 0000–0017 迁移时间线与 schema 生成链路                               |
| [09-online-d1-state.md](./09-online-d1-state.md) | 当前 Cloudflare D1 线上表状态与数据量快照                            |

## 事实源（修改数据模型时先改这里）

| 事实源                | 路径                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------ |
| MySQL Drizzle schema  | `apps/server/src/servers/common/database/schema.mysql.ts`                            |
| SQLite Drizzle schema | `apps/server/src/servers/common/database/schema.sqlite.ts`                           |
| 驱动切换 facade       | `apps/server/src/servers/common/database/schema.ts`                                  |
| SQLite 内嵌建表 SQL   | `apps/server/src/servers/common/database/sqlite-schema.ts`                           |
| MySQL 迁移            | `apps/server/drizzle/0000`–`0017` + `meta/`                                          |
| SQLite 迁移快照       | `apps/server/drizzle-sqlite/`                                                        |
| D1 初始化 SQL         | `apps/server/d1/schema.sql`（由 `scripts/dump-d1-schema.ts` 生成）                   |
| D1 RBAC 种子          | `apps/server/d1/seed.sql`                                                            |
| DSH 持久化插件        | `apps/hola/harness-plugins/session-persistence-mysql` / `session-persistence-sqlite` |

## 表清单总览

### 产品表（Drizzle，37 张）

| 领域           | 表                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 身份与 RBAC    | `core_operators`、`core_users`、`admin_managers`、`core_roles`、`core_permissions`、`core_role_permissions`、`core_user_roles`、`admin_manager_roles`、`core_refresh_tokens`、`core_email_verifications`、`core_oauth_identities`、`core_oauth_tickets` |
| 审计           | `core_audit_logs`                                                                                                                                                                                                                                       |
| Hola 会话      | `hola_sessions`、`hola_session_events`、`hola_session_files`、`hola_session_attachments`、`hola_session_agents`                                                                                                                                         |
| 供应商与模型   | `hola_ai_providers`、`hola_ai_provider_models`                                                                                                                                                                                                          |
| OpenBot 工作区 | `hola_workspaces`、`hola_projects`、`hola_tasks`、`hola_resources`                                                                                                                                                                                      |
| 扩展资产       | `hola_skills`、`hola_mcp_servers`、`hola_agents`                                                                                                                                                                                                        |
| 自动化         | `hola_automations`、`hola_automation_runs`                                                                                                                                                                                                              |
| 场景模版       | `hola_templates`                                                                                                                                                                                                                                        |
| Hub 官方验证   | `hub_assets`、`hub_asset_versions`、`hub_asset_reviews`、`hub_installations`、`hub_requirements`、`hub_requirement_votes`、`hub_requirement_comments`                                                                                                   |

### Harness 插件表（2 张）

| 表                   | 说明                                             |
| -------------------- | ------------------------------------------------ |
| `dsh_sessions`       | Harness 会话日志头、事件计数、写租约与用户作用域 |
| `dsh_session_events` | Harness 追加式事件日志                           |

### 系统表

| 表                     | 说明                                              |
| ---------------------- | ------------------------------------------------- |
| `__drizzle_migrations` | 仅 MySQL 迁移记录（drizzle-kit 维护），不参与业务 |

## 存储驱动与表数量

| 存储                        | 产品表 | DSH 表                  | 系统表                    | 合计 |
| --------------------------- | ------ | ----------------------- | ------------------------- | ---- |
| MySQL（云端 Server / 测试） | 37     | 2（插件挂载时创建）     | `__drizzle_migrations`    | 32   |
| 桌面本地 SQLite             | 37     | 2（同一 SQLite 文件）   | —（SQLite 用内嵌 schema） | 31   |
| Cloudflare D1               | 37     | 0（边缘对话不经过 DSH） | —                         | 29   |

v0.73.0 新增：`hub_*`（官方验证资产目录、版本、审核、安装与需求池）与 `hola_templates`（四场景模版），三端同构迁移见 `apps/server/d1/migrations/0004_hub.sql`。

v0.72.0 新增：`core_email_verifications`（6 位码与链接哈希、过期与尝试次数）、`core_oauth_identities`（Google/GitHub 身份绑定）、`core_oauth_tickets`（OAuth 回调一次性登录票据）；`core_users` 扩展个人资料字段并启用既有 `email_verified_at` 作为登录校验门。

## 阅读约定

- **表级主键**：除关联表使用联合主键外，业务表均为 `varchar(36)` UUID（`hola_session_events.id` 为自增 `bigint`）。
- **时间字段**：MySQL 用 `timestamp` / `timestamp(3)`；SQLite / D1 用 `integer` epoch 毫秒（`unixepoch() * 1000`）。
- **枚举字段**：MySQL 用 `enum`；SQLite / D1 用 `text` + 应用层 union 类型约束。
- **布尔字段**：MySQL 用 `boolean`（`tinyint(1)`）；SQLite / D1 用 `integer` `0/1`。
- **JSON 字段**：MySQL 用原生 `json`；SQLite / D1 用 `text` 存 JSON 字符串（Drizzle `mode: 'json'`）。
- **归属隔离**：产品接口的 `owner_id` 永远取 JWT `sub`，不接受请求体传入；他人资源按 404 处理。
- 文档未列具体密钥/密码哈希/真实邮箱，线上快照只包含结构化表名与行数。
