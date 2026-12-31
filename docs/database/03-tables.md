# 表字典（26 张 Drizzle 产品表）

字段类型以 MySQL schema 为准；SQLite / D1 类型映射见 [07-storage-drivers.md](./07-storage-drivers.md)。
所有表均不包含真实密钥或密码明文。

---

## 一、身份、运营商与 RBAC

### `core_operators`

管理端维护的运营主体，Hola 用户可归属到某个运营商。

| 字段                        | MySQL 类型                  | 约束 / 默认               | 说明       |
| --------------------------- | --------------------------- | ------------------------- | ---------- |
| `id`                        | `varchar(36)`               | PK                        | UUID       |
| `code`                      | `varchar(64)`               | NOT NULL, UNIQUE          | 运营商编码 |
| `name`                      | `varchar(128)`              | NOT NULL                  | 运营商名称 |
| `contact_name`              | `varchar(64)`               | NULL                      | 联系人     |
| `contact_email`             | `varchar(254)`              | NULL                      | 联系邮箱   |
| `contact_phone`             | `varchar(32)`               | NULL                      | 联系电话   |
| `description`               | `varchar(255)`              | NULL                      | 描述       |
| `status`                    | `enum('active','disabled')` | NOT NULL DEFAULT `active` | 状态       |
| `created_at` / `updated_at` | `timestamp`                 | NOT NULL DEFAULT now()    | 时间戳     |

- 索引：`core_operators_code_uq`（UNIQUE `code`）、`core_operators_status_idx`（`status`）。
- 归属：`widgets/manager/core_operators.service.ts`、`hola-metrics.service.ts`、`hola-sessions.service.ts`、`core_users.service.ts`；路由 `/manager/hola/core_operators*`。
- 删除运营商时 `core_users.operator_id` 置 NULL（`ON DELETE SET NULL`）。

### `core_users`

Hola 产品端注册用户。

| 字段                        | MySQL 类型                  | 约束 / 默认                             | 说明                                                                           |
| --------------------------- | --------------------------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| `id`                        | `varchar(36)`               | PK                                      | UUID；本地/云端认证映射的稳定用户 id                                           |
| `email`                     | `varchar(254)`              | NOT NULL, UNIQUE                        | 登录邮箱（唯一索引 `core_users_email_uq`）                                     |
| `password_hash`             | `varchar(255)`              | NOT NULL                                | PBKDF2-SHA256 哈希（兼容校验存量 Argon2id 并重哈希）；本地 SQLite 模式为空占位 |
| `display_name`              | `varchar(64)`               | NOT NULL                                | 显示名                                                                         |
| `avatar_url`                | `varchar(512)`              | NULL                                    | 头像地址                                                                       |
| `status`                    | `enum('active','disabled')` | NOT NULL DEFAULT `active`               | 账号状态                                                                       |
| `operator_id`               | `varchar(36)`               | NULL, FK → `core_operators.id` SET NULL | 所属运营商                                                                     |
| `email_verified_at`         | `timestamp`                 | NULL                                    | 邮箱校验时间；NULL 时禁止登录与第三方身份归并                                  |
| `last_login_at`             | `timestamp`                 | NULL                                    | 最近登录时间                                                                   |
| `github_url`                | `varchar(512)`              | NULL                                    | 个人中心 GitHub 主页地址                                                       |
| `country`                   | `varchar(100)`              | NULL                                    | 所在国家 / 地区                                                                |
| `work_experience`           | `text`                      | NULL                                    | 工作经历 JSON 数组（与 SQLite/D1 同形）                                        |
| `education`                 | `text`                      | NULL                                    | 教育经历 JSON 数组（与 SQLite/D1 同形）                                        |
| `bio`                       | `text`                      | NULL                                    | 个人详情（≤2000 字符）                                                         |
| `created_at` / `updated_at` | `timestamp`                 | NOT NULL DEFAULT now()                  | 时间戳                                                                         |

- 索引：`core_users_email_uq`、`core_users_operator_idx`。
- 归属：`auth.service.ts`、`email-verification.service.ts`、`oauth.service.ts`、`profile.service.ts`、`access.service.ts`、`biz/auth-guard.ts`、`manager/core_users.service.ts`、`manager/hola-metrics.service.ts`、`manager/hola-sessions.service.ts`、`manager/core_operators.service.ts`。
- 路由：`/auth/*`、`/me`、`/me/profile`、`/manager/core_users*`、`/manager/hola/*`。

### `admin_managers`

Alpha Admin 管理端账号；与 `core_users` 完全分离。

| 字段                        | MySQL 类型                  | 约束 / 默认               | 说明          |
| --------------------------- | --------------------------- | ------------------------- | ------------- |
| `id`                        | `varchar(36)`               | PK                        | UUID          |
| `email`                     | `varchar(254)`              | NOT NULL, UNIQUE          | 管理员邮箱    |
| `password_hash`             | `varchar(255)`              | NOT NULL                  | Argon2id 哈希 |
| `display_name`              | `varchar(64)`               | NOT NULL                  | 显示名        |
| `status`                    | `enum('active','disabled')` | NOT NULL DEFAULT `active` | 状态          |
| `last_login_at`             | `timestamp`                 | NULL                      | 最近登录      |
| `created_at` / `updated_at` | `timestamp`                 | NOT NULL DEFAULT now()    | 时间戳        |

- 索引：`admin_managers_email_uq`。
- 归属：`auth.service.ts`（`loginManager`/`refreshSession`）、`access.service.ts`、`manager/admin_managers.service.ts`、`manager/shared.ts`。
- 路由：`/manager/auth/*`、`/manager/me`、`/manager/admin_managers*`。

### `core_roles`

RBAC 角色目录。

| 字段          | MySQL 类型                      | 约束 / 默认             | 说明                                                       |
| ------------- | ------------------------------- | ----------------------- | ---------------------------------------------------------- |
| `code`        | `varchar(64)`                   | PK                      | 角色编码：`user` / `super_admin` / `admin` / `operator` 等 |
| `name`        | `varchar(128)`                  | NOT NULL                | 展示名                                                     |
| `description` | `varchar(255)`                  | NULL                    | 描述                                                       |
| `scope`       | `enum('user','manager','both')` | NOT NULL DEFAULT `both` | 适用账号域                                                 |
| `created_at`  | `timestamp`                     | NOT NULL DEFAULT now()  | 创建时间                                                   |

- 归属：`seed.ts`、`manager/core_roles.service.ts`、`manager/shared.ts`、`access.service.ts`。
- 路由：`/manager/core_roles*`、`/manager/core_permissions`。

### `core_permissions`

权限目录。

| 字段          | MySQL 类型     | 约束 / 默认            | 说明                                      |
| ------------- | -------------- | ---------------------- | ----------------------------------------- |
| `code`        | `varchar(128)` | PK                     | 权限编码，如 `session:read`、`user:write` |
| `name`        | `varchar(128)` | NOT NULL               | 中文名称                                  |
| `description` | `varchar(255)` | NULL                   | 描述                                      |
| `created_at`  | `timestamp`    | NOT NULL DEFAULT now() | 创建时间                                  |

- 归属：`seed.ts`、`manager/core_roles.service.ts`。

### `core_role_permissions`

角色与权限的多对多关联。

| 字段              | MySQL 类型     | 约束                                     | 说明 |
| ----------------- | -------------- | ---------------------------------------- | ---- |
| `role_code`       | `varchar(64)`  | PK, FK → `core_roles.code` CASCADE       | 角色 |
| `permission_code` | `varchar(128)` | PK, FK → `core_permissions.code` CASCADE | 权限 |

- 主键：`(role_code, permission_code)`。
- 归属：`seed.ts`、`access.service.ts`（`permissionsForRoles`）。

### `core_user_roles`

产品用户与角色的多对多关联。

| 字段          | MySQL 类型    | 约束 / 默认                        | 说明     |
| ------------- | ------------- | ---------------------------------- | -------- |
| `user_id`     | `varchar(36)` | PK, FK → `core_users.id` CASCADE   | 用户     |
| `role_code`   | `varchar(64)` | PK, FK → `core_roles.code` CASCADE | 角色     |
| `assigned_at` | `timestamp`   | NOT NULL DEFAULT now()             | 分配时间 |

- 主键：`(user_id, role_code)`。
- 归属：`auth.service.ts`（注册授予 `user`）、`auth-guard.ts`、`manager/shared.ts`、`manager/core_users.service.ts`、`access.service.ts`。

### `admin_manager_roles`

管理员与角色的多对多关联。

| 字段          | MySQL 类型    | 约束 / 默认                          | 说明     |
| ------------- | ------------- | ------------------------------------ | -------- |
| `manager_id`  | `varchar(36)` | PK, FK → `admin_managers.id` CASCADE | 管理员   |
| `role_code`   | `varchar(64)` | PK, FK → `core_roles.code` CASCADE   | 角色     |
| `assigned_at` | `timestamp`   | NOT NULL DEFAULT now()               | 分配时间 |

- 主键：`(manager_id, role_code)`。
- 归属：`seed.ts`（默认 super_admin）、`manager/admin_managers.service.ts`、`manager/shared.ts`、`access.service.ts`。

### `core_refresh_tokens`

一次性轮换的刷新令牌（只存哈希）。

| 字段           | MySQL 类型               | 约束 / 默认            | 说明                              |
| -------------- | ------------------------ | ---------------------- | --------------------------------- |
| `id`           | `varchar(36)`            | PK                     | UUID                              |
| `subject_kind` | `enum('user','manager')` | NOT NULL               | 主体类型                          |
| `subject_id`   | `varchar(36)`            | NOT NULL               | 主体 id（多态，无 FK）            |
| `token_hash`   | `char(64)`               | NOT NULL, UNIQUE       | refresh token 的 SHA-256 十六进制 |
| `expires_at`   | `timestamp`              | NOT NULL               | 过期时间                          |
| `revoked_at`   | `timestamp`              | NULL                   | 撤销时间                          |
| `user_agent`   | `varchar(255)`           | NULL                   | 客户端 UA                         |
| `ip`           | `varchar(64)`            | NULL                   | 客户端 IP                         |
| `created_at`   | `timestamp`              | NOT NULL DEFAULT now() | 签发时间                          |

- 索引：`core_refresh_tokens_hash_uq`、`core_refresh_tokens_subject_idx`。
- 归属：`auth.service.ts`（`issueTokens`/`refreshSession`/`revokeSession`）。D1 数据迁移不迁移历史令牌。

### `core_email_verifications`

注册与换邮箱的 6 位验证码及一次性验证链接凭据（均只存带盐哈希）。

| 字段          | MySQL 类型                        | 约束 / 默认                        | 说明                                 |
| ------------- | --------------------------------- | ---------------------------------- | ------------------------------------ |
| `id`          | `varchar(36)`                     | PK                                 | UUID                                 |
| `email`       | `varchar(254)`                    | NOT NULL                           | 目标邮箱（register 或 change_email） |
| `user_id`     | `varchar(36)`                     | NULL, FK → `core_users.id` CASCADE | 关联用户                             |
| `purpose`     | `enum('register','change_email')` | NOT NULL                           | 校验用途                             |
| `code_hash`   | `varchar(255)`                    | NOT NULL                           | 6 位码带盐 SHA-256 摘要              |
| `token_hash`  | `varchar(255)`                    | NOT NULL                           | 验证链接一次性 token 的 SHA-256 摘要 |
| `expires_at`  | `timestamp`                       | NOT NULL                           | 过期时间（10 分钟）                  |
| `attempts`    | `int`                             | NOT NULL DEFAULT 0                 | 错误尝试次数（5 次作废）             |
| `consumed_at` | `timestamp`                       | NULL                               | 消费时间；非空即不可复用             |
| `created_at`  | `timestamp`                       | NOT NULL DEFAULT now()             | 签发时间                             |

- 索引：`core_email_verifications_email_idx`、`core_email_verifications_user_idx`。
- 归属：`widgets/auth/email-verification.service.ts`；路由 `/auth/email/*`。

### `core_oauth_identities`

Google / GitHub 外部身份与产品用户的绑定关系。

| 字段                        | MySQL 类型                | 约束 / 默认                            | 说明              |
| --------------------------- | ------------------------- | -------------------------------------- | ----------------- |
| `id`                        | `varchar(36)`             | PK                                     | UUID              |
| `provider`                  | `enum('google','github')` | NOT NULL                               | 第三方平台        |
| `provider_user_id`          | `varchar(255)`            | NOT NULL                               | 第三方稳定用户 ID |
| `user_id`                   | `varchar(36)`             | NOT NULL, FK → `core_users.id` CASCADE | 产品用户          |
| `email`                     | `varchar(254)`            | NOT NULL                               | 第三方已验证邮箱  |
| `created_at` / `updated_at` | `timestamp`               | NOT NULL DEFAULT now()                 | 时间戳            |

- 索引：`core_oauth_identities_provider_user_uq`（provider + provider_user_id）、`core_oauth_identities_provider_owner_uq`（provider + user_id）。
- 归属：`widgets/auth/oauth.service.ts`；路由 `/auth/oauth/*`。

### `core_oauth_tickets`

OAuth 回调 302 交给前端换取 tokens 的一次性票据，避免 access token 出现在 URL / Referer / 日志。

| 字段          | MySQL 类型     | 约束 / 默认                            | 说明               |
| ------------- | -------------- | -------------------------------------- | ------------------ |
| `id`          | `varchar(36)`  | PK                                     | UUID               |
| `token_hash`  | `varchar(255)` | NOT NULL, UNIQUE                       | 票据 SHA-256 摘要  |
| `user_id`     | `varchar(36)`  | NOT NULL, FK → `core_users.id` CASCADE | 登录用户           |
| `expires_at`  | `timestamp`    | NOT NULL                               | 过期时间（5 分钟） |
| `consumed_at` | `timestamp`    | NULL                                   | 消费时间           |
| `created_at`  | `timestamp`    | NOT NULL DEFAULT now()                 | 签发时间           |

- 索引：`core_oauth_tickets_hash_uq`。
- 归属：`widgets/auth/oauth.service.ts`；路由 `POST /auth/oauth/ticket`。

### `core_audit_logs`

管理端写操作审计日志。

| 字段          | MySQL 类型                        | 约束 / 默认            | 说明                     |
| ------------- | --------------------------------- | ---------------------- | ------------------------ |
| `id`          | `varchar(36)`                     | PK                     | UUID                     |
| `actor_kind`  | `enum('user','manager','system')` | NOT NULL               | 操作者类型               |
| `actor_id`    | `varchar(36)`                     | NULL                   | 操作者 id（多态，无 FK） |
| `action`      | `varchar(128)`                    | NOT NULL               | 动作编码                 |
| `target_kind` | `varchar(64)`                     | NULL                   | 目标类型                 |
| `target_id`   | `varchar(64)`                     | NULL                   | 目标 id                  |
| `metadata`    | `json`                            | NULL                   | 变更摘要 JSON            |
| `ip`          | `varchar(64)`                     | NULL                   | 来源 IP                  |
| `created_at`  | `timestamp`                       | NOT NULL DEFAULT now() | 时间                     |

- 索引：`core_audit_logs_action_idx`（`action`、`created_at`）。
- 归属：`manager/audit.service.ts`（`writeAudit`/`listAuditLogs`）；写入方包括 `core_users/core_operators/admin_managers/core_roles.service.ts`；路由 `/manager/audit-logs`。

---

## 二、OpenBot 工作区与扩展资产

### `hola_projects`

归属于用户的命名工作目录。

| 字段                        | MySQL 类型                  | 约束 / 默认                            | 说明                                   |
| --------------------------- | --------------------------- | -------------------------------------- | -------------------------------------- |
| `id`                        | `varchar(36)`               | PK                                     | UUID                                   |
| `owner_id`                  | `varchar(36)`               | NOT NULL, FK → `core_users.id` CASCADE | 所属用户                               |
| `name`                      | `varchar(128)`              | NOT NULL                               | 项目名                                 |
| `path`                      | `varchar(700)`              | NOT NULL                               | 目录路径（长度受唯一索引字节上限约束） |
| `description`               | `varchar(255)`              | NULL                                   | 描述                                   |
| `status`                    | `enum('active','archived')` | NOT NULL DEFAULT `active`              | 状态                                   |
| `created_at` / `updated_at` | `timestamp`                 | NOT NULL DEFAULT now()                 | 时间戳                                 |

- 索引：`hola_projects_owner_path_uq`（UNIQUE `(owner_id, path)`）、`hola_projects_owner_idx`（`owner_id, updated_at`）。
- 归属：`widgets/openbot/projects/projects.service.ts`、`widgets/openbot/shared.ts`、`widgets/session/session.service.ts`（项目工作目录）；路由 `/openbot/projects*`。

### `hola_workspaces`

云端（Cloudflare D1）用户工作目录表：每个用户一条个人根目录，工作目录与会话默认目录挂在个人根下；本地文件系统模式仍直接使用磁盘目录。

| 字段                        | MySQL 类型                               | 约束 / 默认                            | 说明                                     |
| --------------------------- | ---------------------------------------- | -------------------------------------- | ---------------------------------------- |
| `id`                        | `varchar(36)`                            | PK                                     | UUID                                     |
| `owner_id`                  | `varchar(36)`                            | NOT NULL, FK → `core_users.id` CASCADE | 所属用户                                 |
| `name`                      | `varchar(128)`                           | NOT NULL                               | 目录名（个人根为「个人目录」）           |
| `path`                      | `varchar(700)`                           | NOT NULL                               | 绝对路径（`/workspaces/<ownerId>/...`）  |
| `parent_path`               | `varchar(700)`                           | NULL                                   | 父目录路径；个人根为 NULL                |
| `kind`                      | `enum('personal','directory','session')` | NOT NULL DEFAULT `directory`           | 个人根 / 用户新建工作目录 / 会话默认目录 |
| `created_at` / `updated_at` | `timestamp`                              | NOT NULL DEFAULT now()                 | 时间戳                                   |

- 唯一索引：`hola_workspaces_owner_path_uq`（`(owner_id, path)`）；索引：`hola_workspaces_owner_parent_idx`（`owner_id, parent_path`）。
- 归属：`widgets/workspace/cloud-workspace.service.ts`、`cloud-workspace.path.ts`、`widgets/openbot/fs/fs.service.ts`；路由 `/openbot/fs/directories`、`/openbot/projects*`、`/sessions*`。
- 隔离：路径必须位于 `/workspaces/<ownerId>` 内，拒绝 `..`、反斜杠、空字节与跨用户目录；目录选择器只展示 `kind=directory` 的条目。

### `hola_tasks`

项目下的轻量任务项。

| 字段                        | MySQL 类型                              | 约束 / 默认                            | 说明       |
| --------------------------- | --------------------------------------- | -------------------------------------- | ---------- |
| `id`                        | `varchar(36)`                           | PK                                     | UUID       |
| `owner_id`                  | `varchar(36)`                           | NOT NULL, FK → `core_users.id` CASCADE | 所属用户   |
| `project_id`                | `varchar(36)`                           | NULL, FK → `hola_projects.id` SET NULL | 所属项目   |
| `assignee_agent_id`         | `varchar(36)`                           | NULL, FK → `hola_agents.id` SET NULL   | 负责 Agent |
| `title`                     | `varchar(255)`                          | NOT NULL                               | 标题       |
| `description`               | `text`                                  | NULL                                   | 描述       |
| `status`                    | `enum('todo','doing','done','blocked')` | NOT NULL DEFAULT `todo`                | 状态       |
| `priority`                  | `enum('low','medium','high')`           | NOT NULL DEFAULT `medium`              | 优先级     |
| `due_at`                    | `timestamp`                             | NULL                                   | 截止时间   |
| `created_at` / `updated_at` | `timestamp`                             | NOT NULL DEFAULT now()                 | 时间戳     |

- 索引：`hola_tasks_owner_idx`（`owner_id, status`）、`hola_tasks_project_idx`。
- 归属：`widgets/openbot/tasks/tasks.service.ts`；路由 `/openbot/tasks*`。

### `hola_resources`

附加到项目的文件/链接/笔记资源。

| 字段                        | MySQL 类型                   | 约束 / 默认                            | 说明              |
| --------------------------- | ---------------------------- | -------------------------------------- | ----------------- |
| `id`                        | `varchar(36)`                | PK                                     | UUID              |
| `owner_id`                  | `varchar(36)`                | NOT NULL, FK → `core_users.id` CASCADE | 所属用户          |
| `project_id`                | `varchar(36)`                | NULL, FK → `hola_projects.id` SET NULL | 所属项目          |
| `name`                      | `varchar(128)`               | NOT NULL                               | 名称              |
| `kind`                      | `enum('file','link','note')` | NOT NULL DEFAULT `file`                | 类型              |
| `location`                  | `varchar(1024)`              | NOT NULL                               | 路径/URL/内容位置 |
| `description`               | `varchar(255)`               | NULL                                   | 描述              |
| `created_at` / `updated_at` | `timestamp`                  | NOT NULL DEFAULT now()                 | 时间戳            |

- 索引：`hola_resources_owner_idx`（`owner_id, kind`）、`hola_resources_project_idx`。
- 归属：`widgets/openbot/resources/resources.service.ts`；路由 `/openbot/resources*`。

### `hola_skills`

用户 Skill 资产：保存 SKILL.md 指令与运行端同步状态。

| 字段                        | MySQL 类型                           | 约束 / 默认                            | 说明                                    |
| --------------------------- | ------------------------------------ | -------------------------------------- | --------------------------------------- |
| `id`                        | `varchar(36)`                        | PK                                     | UUID                                    |
| `owner_id`                  | `varchar(36)`                        | NOT NULL, FK → `core_users.id` CASCADE | 所属用户                                |
| `name`                      | `varchar(128)`                       | NOT NULL                               | 名称（导入时为 kebab-case slug）        |
| `source`                    | `enum('builtin','local','registry')` | NOT NULL DEFAULT `local`               | 来源                                    |
| `config`                    | `json`                               | NULL                                   | 历史/插件配置                           |
| `enabled`                   | `boolean`                            | NOT NULL DEFAULT true                  | 是否启用                                |
| `description`               | `varchar(512)`                       | NOT NULL DEFAULT `''`                  | frontmatter 描述                        |
| `version`                   | `varchar(64)`                        | NOT NULL DEFAULT `'0.0.0'`             | 版本                                    |
| `source_url`                | `text`                               | NULL                                   | URL 导入地址（已去除查询参数）          |
| `checksum`                  | `varchar(64)`                        | NULL                                   | 内容 SHA-256                            |
| `manifest`                  | `json`                               | NULL                                   | 规范化 `hola-skill/v1` manifest         |
| `status`                    | `varchar(32)`                        | NOT NULL DEFAULT `'installed'`         | 安装/同步状态                           |
| `status_message`            | `text`                               | NULL                                   | 状态说明/错误                           |
| `runtime_capabilities`      | `json`                               | NULL                                   | 当前运行端能力（instructions/files 等） |
| `installed_at`              | `timestamp`                          | NULL                                   | 安装时间                                |
| `synced_at`                 | `timestamp`                          | NULL                                   | 最近同步到运行端时间                    |
| `created_at` / `updated_at` | `timestamp`                          | NOT NULL DEFAULT now()                 | 时间戳                                  |

- 索引：`hola_skills_owner_name_uq`（UNIQUE `(owner_id, name)`）。
- 归属：`widgets/openbot/assets/skill.service.ts`、`asset.runtime.ts`、`asset.source.ts`、`skill.manifest.ts`、`skill.sync.ts`、`widgets/chat/chat.hola_skills.ts`、`widgets/harness/harness.service.ts`；路由 `/openbot/assets/skills*`（含 import/probe/sync）。

### `hola_mcp_servers`

MCP 服务资产：规范化 manifest、加密密钥、探测状态与工具缓存。

| 字段                         | MySQL 类型                        | 约束 / 默认                            | 说明                                           |
| ---------------------------- | --------------------------------- | -------------------------------------- | ---------------------------------------------- |
| `id`                         | `varchar(36)`                     | PK                                     | UUID                                           |
| `owner_id`                   | `varchar(36)`                     | NOT NULL, FK → `core_users.id` CASCADE | 所属用户                                       |
| `name`                       | `varchar(128)`                    | NOT NULL                               | 展示名称                                       |
| `transport`                  | `enum('stdio','streamable-http')` | NOT NULL                               | 传输方式（旧 http/sse 迁移为 streamable-http） |
| `config`                     | `json`                            | NULL                                   | 非敏感规范化配置（兼容展示）                   |
| `enabled`                    | `boolean`                         | NOT NULL DEFAULT true                  | 是否启用                                       |
| `server_name`                | `varchar(64)`                     | NULL                                   | 工具命名空间 `[A-Za-z0-9_-]{1,32}`             |
| `description`                | `varchar(512)`                    | NOT NULL DEFAULT `''`                  | 描述                                           |
| `version`                    | `varchar(64)`                     | NOT NULL DEFAULT `'0.0.0'`             | 版本                                           |
| `source_url`                 | `text`                            | NULL                                   | URL 导入地址                                   |
| `checksum`                   | `varchar(64)`                     | NULL                                   | manifest+密钥键摘要                            |
| `manifest`                   | `json`                            | NULL                                   | 规范化 `hola-mcp/v1` manifest（不含密钥值）    |
| `secrets_cipher`             | `text`                            | NULL                                   | AES-256-GCM 加密的 env/headers 密钥            |
| `status`                     | `varchar(32)`                     | NOT NULL DEFAULT `'probing'`           | installing/probing/connected/needs_auth/...    |
| `status_message`             | `text`                            | NULL                                   | 状态说明/错误                                  |
| `tool_count`                 | `int`                             | NOT NULL DEFAULT 0                     | 探测到的工具数量                               |
| `tools_cache`                | `json`                            | NULL                                   | 探测到的工具名/描述缓存                        |
| `last_probe_at`              | `timestamp`                       | NULL                                   | 最近探测时间                                   |
| `runtime_capabilities`       | `json`                            | NULL                                   | 当前运行端支持的 transport                     |
| `installed_at` / `synced_at` | `timestamp`                       | NULL                                   | 安装/同步时间                                  |
| `created_at` / `updated_at`  | `timestamp`                       | NOT NULL DEFAULT now()                 | 时间戳                                         |

- 索引：`hola_mcp_servers_owner_name_uq`（UNIQUE `(owner_id, name)`）、`hola_mcp_servers_owner_server_idx`（`owner_id, server_name`）。
- 归属：`widgets/openbot/assets/mcp.service.ts`、`mcp.manifest.ts`、`mcp.patch.ts`、`mcp.probe.ts`、`harness.capabilities.ts`；路由 `/openbot/assets/mcp-servers*`（含 import/probe/retry/sync）。

### `hola_agents`

智能体/Agent 预设配置。

| 字段                        | MySQL 类型     | 约束 / 默认                            | 说明       |
| --------------------------- | -------------- | -------------------------------------- | ---------- |
| `id`                        | `varchar(36)`  | PK                                     | UUID       |
| `owner_id`                  | `varchar(36)`  | NOT NULL, FK → `core_users.id` CASCADE | 所属用户   |
| `name`                      | `varchar(128)` | NOT NULL                               | 名称       |
| `description`               | `varchar(255)` | NULL                                   | 描述       |
| `config`                    | `json`         | NULL                                   | Agent 配置 |
| `enabled`                   | `boolean`      | NOT NULL DEFAULT true                  | 是否启用   |
| `created_at` / `updated_at` | `timestamp`    | NOT NULL DEFAULT now()                 | 时间戳     |

- 索引：`hola_agents_owner_name_uq`（UNIQUE `(owner_id, name)`）。
- 归属：`widgets/openbot/assets/agent.service.ts`、`session.service.ts`（`assertAgentRefs`）；被 `hola_session_agents`、`hola_tasks.assignee_agent_id` 引用。

---

## 三、Hola 会话域

### `hola_sessions`

Hola 对话会话元数据。

| 字段                        | MySQL 类型                                          | 约束 / 默认                            | 说明                                           |
| --------------------------- | --------------------------------------------------- | -------------------------------------- | ---------------------------------------------- |
| `id`                        | `varchar(36)`                                       | PK                                     | UUID                                           |
| `owner_id`                  | `varchar(36)`                                       | NOT NULL, FK → `core_users.id` CASCADE | 归属用户（永远取 JWT `sub`）                   |
| `title`                     | `varchar(255)`                                      | NOT NULL                               | 标题；默认「新对话」，首条消息后可自动生成标题 |
| `provider_kind`             | `varchar(32)`                                       | NULL                                   | 会话级供应商类型覆盖                           |
| `model`                     | `varchar(128)`                                      | NULL                                   | 会话级模型覆盖                                 |
| `reasoning_effort`          | `varchar(16)`                                       | NULL                                   | 推理等级覆盖                                   |
| `context_window`            | `int unsigned`                                      | NULL                                   | 上下文窗口覆盖                                 |
| `max_output`                | `int unsigned`                                      | NULL                                   | 最大输出覆盖                                   |
| `project_id`                | `varchar(36)`                                       | NULL, FK → `hola_projects.id` SET NULL | 所属项目                                       |
| `workspace_dir`             | `varchar(1024)`                                     | NULL                                   | 会话工作目录                                   |
| `permission_preset`         | `enum('read-only','workspace-write','full-access')` | NULL                                   | 权限预设                                       |
| `plan_mode`                 | `boolean`                                           | NOT NULL DEFAULT false                 | 计划模式开关                                   |
| `plan_document`             | `text`                                              | NULL                                   | 待审阅计划文档                                 |
| `plan_status`               | `enum('pending','approved','rejected','dismissed')` | NULL                                   | 计划审阅状态                                   |
| `goal_text`                 | `text`                                              | NULL                                   | 会话长期目标                                   |
| `goal_status`               | `enum('active','paused')`                           | NULL                                   | 目标状态                                       |
| `status`                    | `enum('active','archived')`                         | NOT NULL DEFAULT `active`              | 会话状态                                       |
| `pinned`                    | `boolean`                                           | NOT NULL DEFAULT false                 | 置顶                                           |
| `deleted_at`                | `timestamp`                                         | NULL                                   | 软删除时间；读取默认过滤                       |
| `created_at` / `updated_at` | `timestamp`                                         | NOT NULL DEFAULT now()                 | 时间戳（列表按 pinned、updated_at 排序）       |

- 索引：`hola_sessions_owner_idx`（`owner_id, updated_at`）、`hola_sessions_project_idx`、`hola_sessions_owner_deleted_idx`（`owner_id, deleted_at`）。
- 归属：`widgets/session/session.service.ts`、`session.fork.ts`、`session.branch.ts`、`session.clone.ts`、`chat/*`、`title.service.ts`、`manager/hola-sessions.service.ts`、`manager/hola-metrics.service.ts`。
- 路由：`/sessions*`、`/openbot/chat/sessions/:id/*`、`/manager/hola/sessions*`。

### `hola_session_events`

会话的追加式事件日志（聊天、工具、通知、反馈、导出等）。

| 字段         | MySQL 类型        | 约束 / 默认                               | 说明                                                        |
| ------------ | ----------------- | ----------------------------------------- | ----------------------------------------------------------- |
| `id`         | `bigint unsigned` | PK AUTO_INCREMENT                         | 全局事件 id（游标）                                         |
| `session_id` | `varchar(36)`     | NOT NULL, FK → `hola_sessions.id` CASCADE | 会话                                                        |
| `seq`        | `int unsigned`    | NOT NULL                                  | 同一会话内递增序号                                          |
| `type`       | `varchar(64)`     | NOT NULL                                  | 事件类型，见 [06-session-events.md](./06-session-events.md) |
| `payload`    | `json`            | NOT NULL                                  | 事件载荷                                                    |
| `created_at` | `timestamp(3)`    | NOT NULL DEFAULT now()                    | 毫秒时间；工具耗时按毫秒计算                                |

- 唯一索引：`hola_session_events_seq_uq`（`(session_id, seq)`）。
- 归属：`session.service.ts`（`appendEvent`/`listEvents`）、`chat.history.ts`、`chat.export.ts`、`chat.feedback.ts`、`chat.jobs.ts`、`chat.subagents.ts`、`chat-status.ts`、`manager/hola-sessions.service.ts`、`manager/hola-metrics.service.ts`。
- 路由：`/sessions/:id/events`、`/sessions/:id/export`、`/openbot/chat/sessions/:id/*`、`/manager/hola/*`。

### `hola_session_files`

会话上传文件（内容以 base64 存库）。

| 字段         | MySQL 类型     | 约束 / 默认                               | 说明                   |
| ------------ | -------------- | ----------------------------------------- | ---------------------- |
| `id`         | `varchar(36)`  | PK                                        | UUID                   |
| `session_id` | `varchar(36)`  | NOT NULL, FK → `hola_sessions.id` CASCADE | 会话                   |
| `name`       | `varchar(255)` | NOT NULL                                  | 文件名                 |
| `mime_type`  | `varchar(128)` | NOT NULL                                  | MIME 类型              |
| `size`       | `int unsigned` | NOT NULL                                  | 原始字节数（上限 4MB） |
| `content`    | `longtext`     | NOT NULL                                  | base64 内容            |
| `created_at` | `timestamp`    | NOT NULL DEFAULT now()                    | 上传时间               |

- 索引：`hola_session_files_session_idx`。
- 归属：`widgets/session/session.files.ts`、`session.clone.ts`；路由 `POST /sessions/:id/files`、`GET /sessions/:id/files/:fileId/content`。

### `hola_session_attachments`

会话附件索引（可指向上传文件或外部路径）。

| 字段         | MySQL 类型                    | 约束 / 默认                               | 说明                       |
| ------------ | ----------------------------- | ----------------------------------------- | -------------------------- |
| `id`         | `varchar(36)`                 | PK                                        | UUID                       |
| `session_id` | `varchar(36)`                 | NOT NULL, FK → `hola_sessions.id` CASCADE | 会话                       |
| `name`       | `varchar(255)`                | NOT NULL                                  | 展示名                     |
| `path`       | `varchar(1024)`               | NOT NULL                                  | `file:<fileId>` 或外部路径 |
| `kind`       | `enum('file','image','link')` | NOT NULL DEFAULT `file`                   | 附件类型                   |
| `size`       | `bigint unsigned`             | NULL                                      | 字节数                     |
| `created_at` | `timestamp`                   | NOT NULL DEFAULT now()                    | 创建时间                   |

- 索引：`hola_session_attachments_session_idx`。
- 归属：`session.service.ts`（创建会话时写入、`getSession` 读取）、`session.clone.ts`；路由 `POST /sessions` / `GET /sessions/:id`。

### `hola_session_agents`

会话成员 Agent 关联。

| 字段         | MySQL 类型    | 约束 / 默认                         | 说明     |
| ------------ | ------------- | ----------------------------------- | -------- |
| `session_id` | `varchar(36)` | PK, FK → `hola_sessions.id` CASCADE | 会话     |
| `agent_id`   | `varchar(36)` | PK, FK → `hola_agents.id` CASCADE   | Agent    |
| `created_at` | `timestamp`   | NOT NULL DEFAULT now()              | 关联时间 |

- 主键：`(session_id, agent_id)`。
- 归属：`session.service.ts`、`session.clone.ts`。

---

## 四、供应商与模型

### `hola_ai_providers`

用户/部署级 AI 供应商与凭据配置。

| 字段                        | MySQL 类型                                       | 约束 / 默认                        | 说明                                           |
| --------------------------- | ------------------------------------------------ | ---------------------------------- | ---------------------------------------------- |
| `id`                        | `varchar(36)`                                    | PK                                 | UUID                                           |
| `owner_id`                  | `varchar(36)`                                    | NULL, FK → `core_users.id` CASCADE | 所属用户；NULL 为部署级                        |
| `kind`                      | `enum('openai','anthropic','deepseek','custom')` | NOT NULL                           | 供应商类型/接线协议                            |
| `label`                     | `varchar(128)`                                   | NOT NULL                           | 展示名                                         |
| `base_url`                  | `varchar(512)`                                   | NULL                               | 网关地址                                       |
| `api_key_cipher`            | `text`                                           | NULL                               | AES-256-GCM 密文（`v1:iv:tag:data`），只写不读 |
| `model`                     | `varchar(128)`                                   | NULL                               | 默认模型                                       |
| `context_window`            | `int unsigned`                                   | NULL                               | 供应商级上下文窗口                             |
| `max_output`                | `int unsigned`                                   | NULL                               | 供应商级最大输出                               |
| `reasoning`                 | `boolean`                                        | NOT NULL DEFAULT false             | 是否支持推理档位                               |
| `api_key_env`               | `varchar(128)`                                   | NULL                               | 环境变量名回退密钥                             |
| `vendor_id`                 | `varchar(64)`                                    | NULL                               | 厂商目录 id（回填展示）                        |
| `compat`                    | `json`                                           | NULL                               | 路由兼容开关                                   |
| `priority`                  | `int`                                            | NOT NULL DEFAULT 0                 | 优先级                                         |
| `is_default`                | `boolean`                                        | NOT NULL DEFAULT false             | 默认供应商                                     |
| `enabled`                   | `boolean`                                        | NOT NULL DEFAULT true              | 是否启用                                       |
| `created_at` / `updated_at` | `timestamp`                                      | NOT NULL DEFAULT now()             | 时间戳                                         |

- 索引：`hola_ai_providers_owner_idx`（`owner_id, kind`）、`hola_ai_providers_owner_default_idx`（`owner_id, is_default`）。
- 归属：`widgets/openbot/providers/providers.service.ts`、`probe.service.ts`、`chat` 路由（`resolveChatProvider`）；路由 `/openbot/providers*`。

### `hola_ai_provider_models`

供应商模型目录。

| 字段                        | MySQL 类型      | 约束 / 默认                                   | 说明                                   |
| --------------------------- | --------------- | --------------------------------------------- | -------------------------------------- |
| `id`                        | `varchar(36)`   | PK                                            | UUID                                   |
| `provider_id`               | `varchar(36)`   | NOT NULL, FK → `hola_ai_providers.id` CASCADE | 供应商                                 |
| `model`                     | `varchar(128)`  | NOT NULL                                      | 请求模型 id                            |
| `position`                  | `int`           | NOT NULL DEFAULT 0                            | 选择器排序                             |
| `context_window`            | `int unsigned`  | NULL                                          | 单模型上下文覆盖                       |
| `max_output`                | `int unsigned`  | NULL                                          | 单模型输出覆盖                         |
| `input_price`               | `decimal(10,4)` | NULL                                          | 输入价格（USD / 1M tokens）            |
| `output_price`              | `decimal(10,4)` | NULL                                          | 输出价格（USD / 1M tokens）            |
| `enabled`                   | `boolean`       | NOT NULL DEFAULT true                         | 是否可选                               |
| `modalities`                | `json`          | NULL                                          | 输入类型数组：`text/image/video/audio` |
| `created_at` / `updated_at` | `timestamp`     | NOT NULL DEFAULT now()                        | 时间戳                                 |

- 唯一索引：`hola_ai_provider_models_provider_model_uq`（`(provider_id, model)`）；索引 `hola_ai_provider_models_provider_idx`（`provider_id, position`）。
- 归属：`providers.service.ts`（`saveModels`/`loadModels`）；级联删除随 `hola_ai_providers`。

---

## 五、自动化

### `hola_automations`

会话自动化规则（周期执行提示词）。

| 字段                        | MySQL 类型     | 约束 / 默认                            | 说明             |
| --------------------------- | -------------- | -------------------------------------- | ---------------- |
| `id`                        | `varchar(36)`  | PK                                     | UUID             |
| `owner_id`                  | `varchar(36)`  | NOT NULL, FK → `core_users.id` CASCADE | 所属用户         |
| `title`                     | `varchar(255)` | NOT NULL                               | 标题             |
| `prompt`                    | `text`         | NOT NULL                               | 周期提示词       |
| `interval_minutes`          | `int unsigned` | NOT NULL                               | 执行间隔（分钟） |
| `enabled`                   | `boolean`      | NOT NULL DEFAULT true                  | 是否启用         |
| `last_run_at`               | `timestamp`    | NULL                                   | 上次运行         |
| `next_run_at`               | `timestamp`    | NULL                                   | 下次运行         |
| `created_at` / `updated_at` | `timestamp`    | NOT NULL DEFAULT now()                 | 时间戳           |

- 索引：`hola_automations_owner_idx`（`owner_id, updated_at`）。
- 归属：`widgets/openbot/automations/automations.service.ts`、`automations.time.ts`；路由 `/openbot/automations*`。

### `hola_automation_runs`

自动化规则的执行记录。

| 字段            | MySQL 类型                | 约束 / 默认                                  | 说明          |
| --------------- | ------------------------- | -------------------------------------------- | ------------- |
| `id`            | `varchar(36)`             | PK                                           | UUID          |
| `automation_id` | `varchar(36)`             | NOT NULL, FK → `hola_automations.id` CASCADE | 规则          |
| `status`        | `enum('success','error')` | NOT NULL DEFAULT `success`                   | 结果          |
| `message`       | `text`                    | NULL                                         | 结果/错误消息 |
| `created_at`    | `timestamp`               | NOT NULL DEFAULT now()                       | 运行时间      |

- 索引：`hola_automation_runs_automation_idx`（`automation_id, created_at`）。
- 归属：`automations.service.ts`；每次手动/周期执行写入。

---

## v0.73.0 Hub 官方验证资产与场景模版（9 张）

| 表                         | 说明                                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `hub_assets`               | 官方验证资产目录，kind 为 agent/skill/mcp/template，含版本、manifest、校验和、surface、验证等级与审核状态 |
| `hub_asset_versions`       | 语义化版本历史，保留每次发布的 manifest、checksum 与变更说明                                              |
| `hub_asset_reviews`        | 管理员审核决定与意见，同步写 `core_audit_logs`                                                            |
| `hub_installations`        | 用户安装到个人 `hola_*` 的版本锁定与升级关联                                                              |
| `hub_requirements`         | Hola / Hub 需求池，状态机 open→triaged→planned→in_progress→released/declined                              |
| `hub_requirement_votes`    | 需求投票，主键 `(requirement_id, user_id)`，幂等切换                                                      |
| `hub_requirement_comments` | 需求评论与管理员分诊说明                                                                                  |
| `hola_templates`           | 个人场景模版（内置四场景 / 自定义 / Hub 安装），一键起会话并装配资产                                      |

### `hub_assets`

| 字段                        | MySQL 类型                                                           | 约束 / 默认                            | 说明                          |
| --------------------------- | -------------------------------------------------------------------- | -------------------------------------- | ----------------------------- |
| `id`                        | `varchar(36)`                                                        | PK                                     | UUID                          |
| `kind`                      | `enum('agent','skill','mcp','template')`                             | NOT NULL                               | 资产类型                      |
| `name`                      | `varchar(128)`                                                       | NOT NULL                               | `^[a-z0-9][a-z0-9._-]{1,63}$` |
| `display_name`              | `varchar(80)`                                                        | NOT NULL                               | 展示名                        |
| `description`               | `varchar(500)`                                                       | NOT NULL DEFAULT ''                    | 简介                          |
| `category`                  | `varchar(32)`                                                        | NOT NULL DEFAULT 'general'             | 分类                          |
| `tags`                      | `json`                                                               | NOT NULL                               | 标签数组，≤8 个               |
| `version`                   | `varchar(32)`                                                        | NOT NULL DEFAULT '1.0.0'               | 语义化版本                    |
| `manifest`                  | `json`                                                               | NOT NULL                               | 资产声明，禁止明文密钥        |
| `source_url`                | `text`                                                               | NULL                                   | 仅 https 且禁止私网           |
| `checksum`                  | `varchar(64)`                                                        | NULL                                   | manifest SHA-256              |
| `capabilities`              | `json`                                                               | NOT NULL                               | 能力标签数组                  |
| `surface`                   | `enum('cloud','desktop','both')`                                     | NOT NULL DEFAULT 'both'                | 支持运行端                    |
| `verification_level`        | `enum('official','verified','experimental')`                         | NOT NULL DEFAULT 'experimental'        | 官方验证等级                  |
| `status`                    | `enum('draft','pending_review','published','rejected','deprecated')` | NOT NULL DEFAULT 'draft'               | 发布状态机                    |
| `review_note`               | `text`                                                               | NULL                                   | 审核意见                      |
| `install_count`             | `int`                                                                | NOT NULL DEFAULT 0                     | 累计安装量，卸载不自减        |
| `published_at`              | `timestamp`                                                          | NULL                                   | 首次发布时间                  |
| `author_id`                 | `varchar(36)`                                                        | NOT NULL, FK → `core_users.id` CASCADE | 作者                          |
| `created_at` / `updated_at` | `timestamp`                                                          | NOT NULL                               | 时间戳                        |

- 唯一索引：`hub_assets_kind_name_uq`（`(kind, name)`）；索引：`hub_assets_status_kind_idx`、`hub_assets_author_idx`。
- 归属：`widgets/hub/hub.service.ts`。

### `hub_asset_versions`

- `id`、`asset_id`（FK → `hub_assets.id` CASCADE）、`version`、`manifest`、`checksum`、`changelog`、`published_at`、`created_at`。
- 唯一索引：`hub_asset_versions_asset_version_uq`（`(asset_id, version)`）。

### `hub_asset_reviews`

- `id`、`asset_id`、`version_id`、`reviewer_id`（FK → `admin_managers.id` CASCADE）、`decision`（`approve`/`reject`）、`comment`、`created_at`。
- 索引：`hub_asset_reviews_asset_idx`（`(asset_id, created_at)`）。

### `hub_installations`

- `id`、`asset_id`、`version_id`、`owner_id`（FK → `core_users.id` CASCADE）、`target_kind`、`target_id`、`installed_version`、`synced_at`、`created_at`、`updated_at`。
- 唯一索引：`hub_installations_owner_asset_uq`（`(owner_id, asset_id)`）；索引：`hub_installations_owner_idx`、`hub_installations_asset_idx`。
- 归属：`widgets/hub/hub.install.service.ts`；重复安装幂等，升级默认保留本地配置。

### `hub_requirements`

- `id`、`platform`（`hola`/`hub`）、`module`、`title`、`description`、`status`、`priority`（`p0`–`p3`）、`prd_ref`、`submitter_id`（FK → `core_users.id`）、`assignee_id`（FK → `admin_managers.id` SET NULL）、`vote_count`、`closed_at`、`created_at`、`updated_at`。
- 索引：`hub_requirements_board_idx`（`(platform, status, priority)`）、`hub_requirements_submitter_idx`、`hub_requirements_updated_idx`。

### `hub_requirement_votes`

- 主键 `(requirement_id, user_id)`，均带 CASCADE 外键；`created_at`。投票幂等切换。

### `hub_requirement_comments`

- `id`、`requirement_id`（FK CASCADE）、`author_id`、`author_role`（`user`/`manager`）、`body`、`created_at`。
- 索引：`hub_requirement_comments_req_idx`（`(requirement_id, created_at)`）。

### `hola_templates`

- `id`、`owner_id`（FK → `core_users.id` CASCADE）、`scene`（`dev`/`work`/`study`/`fun`）、`name`、`description`、`manifest`、`prompt`、`variables`、`recommended_model`、`asset_refs`、`permission_preset`、`source`（`builtin`/`user`/`hub`）、`hub_asset_id`、`enabled`、`created_at`、`updated_at`。
- 唯一索引：`hola_templates_owner_scene_name_uq`；索引：`hola_templates_owner_scene_idx`。
- 归属：`widgets/hub/template.service.ts`。

---

## 附：表关系速查

| 父表                | 子表                                                                                                                                                                                    | 外键列                                          | 删除行为 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------- |
| `core_operators`    | `core_users`                                                                                                                                                                            | `operator_id`                                   | SET NULL |
| `core_users`        | `core_user_roles`                                                                                                                                                                       | `user_id`                                       | CASCADE  |
| `core_roles`        | `core_user_roles` / `admin_manager_roles` / `core_role_permissions`                                                                                                                     | `role_code`                                     | CASCADE  |
| `core_permissions`  | `core_role_permissions`                                                                                                                                                                 | `permission_code`                               | CASCADE  |
| `admin_managers`    | `admin_manager_roles`                                                                                                                                                                   | `manager_id`                                    | CASCADE  |
| `core_users`        | `hola_workspaces` / `hola_projects` / `hola_sessions` / `hola_ai_providers` / `hola_skills` / `hola_mcp_servers` / `hola_agents` / `hola_tasks` / `hola_resources` / `hola_automations` | `owner_id`                                      | CASCADE  |
| `hola_projects`     | `hola_sessions` / `hola_tasks` / `hola_resources`                                                                                                                                       | `project_id`                                    | SET NULL |
| `hola_agents`       | `hola_tasks`                                                                                                                                                                            | `assignee_agent_id`                             | SET NULL |
| `hola_agents`       | `hola_session_agents`                                                                                                                                                                   | `agent_id`                                      | CASCADE  |
| `hola_sessions`     | `hola_session_events` / `hola_session_files` / `hola_session_attachments` / `hola_session_agents`                                                                                       | `session_id`                                    | CASCADE  |
| `hola_ai_providers` | `hola_ai_provider_models`                                                                                                                                                               | `provider_id`                                   | CASCADE  |
| `hola_automations`  | `hola_automation_runs`                                                                                                                                                                  | `automation_id`                                 | CASCADE  |
| `core_users`        | `hola_templates` / `hub_assets` / `hub_installations` / `hub_requirements` / `hub_requirement_votes`                                                                                    | `owner_id`/`author_id`/`submitter_id`/`user_id` | CASCADE  |
| `hub_assets`        | `hub_asset_versions` / `hub_asset_reviews` / `hub_installations`                                                                                                                        | `asset_id`                                      | CASCADE  |
