# 迁移时间线（MySQL / SQLite / D1）

## 1. MySQL Drizzle 迁移（`apps/server/drizzle/`）

| 迁移                           | 主要变更                                                                                                                                                                                                                                                                                                   | 关联功能                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `0000_hot_nightmare.sql`       | 创建 `hola_agents`、`hola_ai_providers`、`core_audit_logs`、`hola_session_events`、`hola_sessions`、`admin_manager_roles`、`admin_managers`、`hola_mcp_servers`、`core_permissions`、`core_refresh_tokens`、`core_role_permissions`、`core_roles`、`hola_skills`、`core_user_roles`、`core_users` 等基础表 | M0/M1 地基与 RBAC、会话基础      |
| `0001_sudden_stone_men.sql`    | 新增 `hola_session_agents`、`hola_session_attachments`、`hola_projects`、`hola_resources`、`hola_tasks`；`hola_sessions` 增加 `project_id`、`workspace_dir`                                                                                                                                                | 项目/任务/资源与附件             |
| `0002_foamy_the_hunter.sql`    | `hola_ai_providers` 增加 `model`、`context_window`、`max_output`、`reasoning`、`priority`、`is_default`；`hola_sessions` 增加 `deleted_at`；新增索引 `hola_ai_providers_owner_default_idx`                                                                                                                 | 供应商默认/优先级、会话软删除    |
| `0003_grey_madelyne_pryor.sql` | 创建 `hola_ai_provider_models`；`hola_ai_providers` 增加 `api_key_env`、`compat`                                                                                                                                                                                                                           | 模型目录、密钥环境回退、兼容开关 |
| `0004_nice_logan.sql`          | `hola_session_events.created_at` 改为 `timestamp(3)`                                                                                                                                                                                                                                                       | 毫秒级事件时间（工具耗时）       |
| `0005_boring_brood.sql`        | `hola_ai_providers` 增加 `vendor_id`；`hola_ai_provider_models` 增加 `context_window`、`max_output`                                                                                                                                                                                                        | 厂商目录回填、单模型容量         |
| `0006_keen_brood.sql`          | `hola_ai_provider_models` 增加 `input_price`、`output_price`                                                                                                                                                                                                                                               | 模型价格                         |
| `0007_pretty_penance.sql`      | `hola_sessions` 增加 `reasoning_effort`、`context_window`、`max_output`；`hola_ai_provider_models` 增加 `enabled`、`modalities`                                                                                                                                                                            | 会话级模型参数、模型模态         |
| `0008_complete_jimmy_woo.sql`  | `hola_sessions` 增加 `permission_preset`                                                                                                                                                                                                                                                                   | 三档权限预设                     |
| `0009_small_whizzer.sql`       | `hola_sessions` 增加 `plan_mode`、`plan_document`、`plan_status`                                                                                                                                                                                                                                           | Plan 模式                        |
| `0010_magical_martin_li.sql`   | `hola_sessions` 增加 `goal_text`、`goal_status`                                                                                                                                                                                                                                                            | Goal 目标                        |
| `0011_unique_blur.sql`         | 创建 `hola_session_files` + 外键 + 会话索引                                                                                                                                                                                                                                                                | 会话文件上传                     |
| `0012_deep_tana_nile.sql`      | 创建 `hola_automations`、`hola_automation_runs` + 外键 + 索引                                                                                                                                                                                                                                              | 自动化任务                       |
| `0013_tidy_lenny_balinger.sql` | `hola_sessions` 增加 `pinned`                                                                                                                                                                                                                                                                              | 会话置顶                         |
| `0014_abandoned_arachne.sql`   | 创建运营商表与 `core_users.operator_id` 外键与索引（当时旧表名）                                                                                                                                                                                                                                           | 运营商管理                       |
| `0015_scope_rename.sql`        | 一次性重命名 18 张表到 scope 规范（`core_*` / `admin_*` / `hola_*`），同步重命名索引与 22 个外键约束；`openbot_*`→`hola_*`、`ai_providers`/`provider_models`→`hola_ai_providers`/`hola_ai_provider_models`                                                                                                 | Scope 命名规范治理               |
| `0016_stiff_ken_ellis.sql`     | `hola_skills` / `hola_mcp_servers` 增加 manifest、密钥密文、状态、版本与能力字段；transport 归一化为 `stdio` / `streamable-http`（旧 http/sse 迁移）；新增 `hola_mcp_servers_owner_server_idx`                                                                                                             | v0.67.0 Skills / MCP 安装管理    |
| `0017_add_hola_workspaces.sql` | 创建 `hola_workspaces`（个人根/工作目录/会话目录），含 `(owner_id, path)` 唯一索引与父目录索引、用户外键                                                                                                                                                                                                   | v0.69.2 云端个人工作目录         |

> `apps/server/drizzle/meta/` 保存 drizzle-kit 快照与 journal；`__drizzle_migrations` 表由 drizzle-kit 维护，不参与业务。
> `0000`–`0014` 表格中的表名按**当前最终表名**描述，便于阅读；历史 DDL 中的旧名由 `0015_scope_rename.sql` 统一重命名。

## 2. DSH 持久化插件建表

`dsh_sessions` / `dsh_session_events` 不在 Drizzle 迁移中：

- MySQL：`apps/hola/harness-plugins/session-persistence-mysql/src/index.ts` 的 `ensureSchema(pool)` 使用 `CREATE TABLE IF NOT EXISTS` 创建，并通过 `information_schema.COLUMNS` 为存量表补 `owner_id`、`owner_locked_at`、`user_id` 列及索引。
- SQLite：`apps/hola/harness-plugins/session-persistence-sqlite/src/store.ts` 的 `ensureSchema()` 创建同结构表与索引。
- 迁移兼容：旧版 `dsh_sessions` 缺少租约/用户作用域列时会自动 `ALTER TABLE` 补齐。

## 3. SQLite schema 生成链路

```mermaid
flowchart LR
  SchemaSQLite["schema.sqlite.ts\n26 张表定义"] --> DrizzleSQLite["drizzle.sqlite.config.ts\ndrizzle-kit generate"]
  DrizzleSQLite --> SQLFiles["drizzle-sqlite/*.sql + meta"]
  SQLFiles --> Embedded["sqlite-schema.ts\nSQLITE_SCHEMA_STATEMENTS"]
  Embedded --> Runtime["本地 SQLite 启动时执行"]
  Embedded --> Dump["scripts/dump-d1-schema.ts"]
  Dump --> D1Schema["d1/schema.sql\n26 表 + 32 索引 + 14 触发器"]
```

- 本地 SQLite 不再运行迁移文件，而是直接执行内嵌的幂等 `CREATE ... IF NOT EXISTS` 语句（`SQLITE_SCHEMA_STATEMENTS`）；
  启动时会先执行 `sqlite-legacy-migration.ts`，把旧表 `RENAME TABLE` 到 scope 新表名并清理旧索引/触发器名，再为存量资产表补齐 v0.67.0 新增列，最后创建新索引与触发器。
- 存量 D1 库通过 `d1/migrations/0002_asset_manifests.sql` 补齐 v0.67.0 资产列并归一化 transport；`hola_workspaces` 由重新执行 `d1/schema.sql`（`CREATE TABLE IF NOT EXISTS`）创建。
- SQLite 迁移快照：`apps/server/drizzle-sqlite/0002_add_hola_workspaces.sql`。
- D1 使用 `d1/schema.sql`（与 `sqlite-schema.ts` 同源，新增/修改表后运行 `pnpm --filter @colax/server d1:schema` 重新生成并提交）；
  存量 D1 库通过 `d1/migrations/0001_scope_rename.sql` 重命名表并清理旧索引/触发器，再重新执行 `d1/schema.sql`。
- `schema.mysql.ts` 与 `schema.sqlite.ts` 必须保持同表同列；`apps/server/tests/method/servers/common/database/schema-docs.test.ts` 会校验产品表名集合、scope 前缀与本文档条目一致。

## 4. 新增/修改表的推荐流程

1. 修改 `schema.mysql.ts` 与 `schema.sqlite.ts`（保持表名、列名、约束语义一致）。
2. 运行 `pnpm db:generate` 生成 MySQL 迁移，提交 `apps/server/drizzle/*.sql` 与 `meta/`。
3. 更新 `sqlite-schema.ts` / `drizzle-sqlite/`（SQLite 生成链路）。
4. 运行 `pnpm --filter @colax/server d1:schema` 生成最新 `d1/schema.sql`。
5. 更新 `docs/database/03-tables.md`、`02-er-diagrams.md`、`05-module-mapping.md`（如涉及表关系/模块归属）。
6. 运行 `pnpm --filter @colax/server typecheck`、相关测试与文档一致性测试。
