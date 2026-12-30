# 线上 Cloudflare D1 当前状态（快照）

> 快照时间：2026-12-24（UTC）
> 数据库：`colax-cloud`（`database_id: 4fd3c0f2-fd31-4348-9140-837e5c3865bf`，区域 WNAM）
> 访问入口：`colax-api` Worker（`api.colamuse.com`，由 `hola.colamuse.com/colax-api` / `manager.colamuse.com/colax-api` 同源反代）
> 说明：仅记录表名与行数，不包含任何用户邮箱、密钥、事件内容等敏感数据。

## 1. Schema 状态

- 建表脚本：`apps/server/d1/schema.sql`（由 `apps/server/scripts/dump-d1-schema.ts` 生成）
- 包含：**26 张产品表**、**32 个索引/唯一索引**、**14 个 `updated_at` 触发器**
- RBAC 种子：`apps/server/d1/seed.sql`（4 角色 / 16 权限 / 36 角色权限映射）
- 命名迁移：已执行 `apps/server/d1/migrations/0001_scope_rename.sql`（18 张表改为 `core_*` / `admin_*` / `hola_*`）+ 新 `d1/schema.sql` 重建索引/触发器；线上旧表名已不存在
- **不包含**：`dsh_sessions`、`dsh_session_events`、`__drizzle_migrations`
- D1 中不存在桌面/Node 的 `node:sqlite` 文件；所有业务读写经 `worker/d1-client.ts` 的 `raw()` 数组行映射。

## 2. 表行数快照

| 表                         | 线上 D1 行数 | 说明                                               |
| -------------------------- | -----------: | -------------------------------------------------- |
| `core_operators`           |            1 | 运营商                                             |
| `core_users`               |          962 | 产品注册用户                                       |
| `admin_managers`           |            1 | 管理端账号                                         |
| `core_roles`               |            4 | RBAC 角色                                          |
| `core_permissions`         |           16 | 权限点                                             |
| `core_role_permissions`    |           36 | 角色权限映射                                       |
| `core_user_roles`          |          962 | 用户角色映射                                       |
| `admin_manager_roles`      |            3 | 管理员角色映射                                     |
| `core_refresh_tokens`      |           13 | 迁移时未导入旧令牌；当前为验证/登录新产生的令牌    |
| `core_audit_logs`          |           44 | 管理端审计                                         |
| `hola_projects`            |            2 | 项目                                               |
| `hola_sessions`            |          716 | 产品会话                                           |
| `hola_session_events`      |         2000 | 会话事件（含云端对话测试产生的 4 条事件）          |
| `hola_ai_providers`        |            5 | AI 供应商                                          |
| `hola_ai_provider_models`  |           48 | 模型目录（迁移后补齐了 43 条 `OpenCode` 模型记录） |
| `hola_skills`              |           35 | Skills                                             |
| `hola_mcp_servers`         |            0 | MCP 服务                                           |
| `hola_agents`              |            1 | Agent 预设                                         |
| `hola_tasks`               |            0 | 任务                                               |
| `hola_resources`           |            0 | 资源                                               |
| `hola_session_agents`      |            2 | 会话成员                                           |
| `hola_automations`         |            1 | 自动化规则                                         |
| `hola_workspaces`          |            0 | 云端个人/工作目录（v0.69.2 新增）                  |
| `hola_automation_runs`     |          395 | 自动化运行记录                                     |
| `hola_session_files`       |           21 | 上传文件（base64）                                 |
| `hola_session_attachments` |           21 | 附件索引                                           |
| `dsh_sessions`             |            — | 不迁移，表不存在                                   |
| `dsh_session_events`       |            — | 不迁移，表不存在                                   |

## 3. 与 MySQL 源库的迁移差异

| 项目                                    | MySQL 源库（迁移时）                       | D1 线上现状                            |
| --------------------------------------- | ------------------------------------------ | -------------------------------------- |
| 产品表                                  | 26 张                                      | 26 张                                  |
| DSH 日志表                              | `dsh_sessions` / `dsh_session_events` 存在 | 不迁移                                 |
| `core_refresh_tokens`                   | 约 18k 条历史令牌                          | 不迁移历史令牌，仅保留新登录产生的令牌 |
| `hola_sessions` / `hola_session_events` | 迁移快照                                   | 已导入，后续云端测试新增事件           |
| `hola_ai_provider_models`               | 48 条（含 `OpenCode` 43 条模型）           | 已补齐为 48 条                         |
| `__drizzle_migrations`                  | 存在                                       | 不迁移                                 |

## 4. 线上回归检查记录

- `https://api.colamuse.com/healthz` → 200
- `https://hola.colamuse.com/colax-api/healthz` → 200
- `https://manager.colamuse.com/colax-api/healthz` → 200
- 管理端登录 `POST /manager/auth/login` → 200（迁移后管理员可登录）
- 管理端用户列表 `/manager/core_users` → 962 个用户
- 管理端会话日志 `/manager/hola/sessions?searchField=all` → 200（修复 D1 JOIN 同名列映射后）
- 管理端会话详情/预览 → 200

## 5. 后续维护

- 重新从 MySQL 迁移时：先清空目标 D1 产品表或使用新库，按 `d1/schema.sql` → 数据导出 SQL → `d1/seed.sql` 的顺序执行，并校验各表行数。
- 每次线上数据修复（如补齐 `hola_ai_provider_models`）后更新本快照的对应行数。
- 不要把真实用户数据、邮箱、令牌或事件明文写入本目录。
