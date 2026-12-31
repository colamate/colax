# 数据表命名规范（已生效）

> 状态：**已评审通过并生效**（2026-12-24）。评审结论：Scope 使用 `core_` / `hola_` / `admin_` / `dsh_`；`operators` 归属 `core_operators`；`managers` / `manager_roles` 归属 `admin_managers` / `admin_manager_roles`；供应商模型使用 `hola_ai_providers` / `hola_ai_provider_models`；18 张存量表已完成一次性重命名；`openbot_*` 表改为 `hola_projects` / `hola_tasks` / `hola_resources`（API 路径 `/openbot/*` 暂保持不变）；列名规则仅用于新表/重命名表。
> 适用仓库：`colax`（Hola、Alpha Admin/Manager、Server、官网）。
> 范围：业务表、关联表、Harness 插件表、索引/约束/触发器命名，以及新增表的评审流程。

## 1. 改造前现状审计结论（历史记录）

当前 27 张业务/日志表的命名**没有统一的产品归属前缀**，存在三类混用：

| 现状             | 表                                                                                                                                                                                                                | 问题                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 已带产品前缀     | `hola_sessions`、`hola_session_events`、`hola_session_files`、`hola_session_attachments`、`hola_session_agents`、`hola_automations`、`hola_automation_runs`                                                       | 符合方向，但只覆盖 Hola 的会话/自动化                                          |
| 历史品牌前缀     | `openbot_projects`、`openbot_tasks`、`openbot_resources`                                                                                                                                                          | 产品已更名 Hola，`openbot_*` 属于历史遗留                                      |
| 无前缀           | `users`、`managers`、`operators`、`roles`、`permissions`、`role_permissions`、`user_roles`、`manager_roles`、`refresh_tokens`、`audit_logs`、`ai_providers`、`provider_models`、`skills`、`mcp_servers`、`agents` | 无法从表名直接判断公共表还是 Hola 专属；`skills`/`agents` 容易被误认为公共能力 |
| 外部引擎命名空间 | `dsh_sessions`、`dsh_session_events`                                                                                                                                                                              | 由 DeepSeek Harness 持久化插件维护，属于外部命名空间                           |

其他观察：

- 基础风格总体较好：全小写 `snake_case`、表名复数、外键 `*_id`、时间 `created_at/updated_at`。
- 关系表基本遵循 `<parent>_<child>`（`user_roles`、`role_permissions`、`manager_roles`、`hola_session_agents`），但缺少归属前缀。
- `ai_providers` 与 `provider_models` 的实体词不统一（`ai_providers` 带 `ai_`，`provider_models` 不带）。
- 布尔列存在 `enabled`、`pinned`、`reasoning`、`is_default` 混用；历史遗留，建议新表统一规则、存量不强制改名。
- DSH 两张表由上游插件契约管理，不应为本项目命名规范强行重命名。

## 2. 命名目标

通过表名可直接回答四个问题：

1. **属于哪个产品/域**：看前缀 `core_` / `hola_` / `admin_` / `dsh_`。
2. **是否公共**：`core_` = 跨产品公共；`hola_` = Hola 专属；`admin_` = 管理端专属；`dsh_` = 外部引擎。
3. **是什么实体/关系**：看主体复数名词，或 `<父单数>_<子复数>` 关系结构。
4. **如何扩展**：新增表按统一模板命名，无需再发明新的产品前缀或历史品牌前缀。

## 3. 产品/归属代码（Scope）

| Scope   | 含义                          | 归属                        | 典型内容                                                                    | 引用规则                                         |
| ------- | ----------------------------- | --------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------ |
| `core`  | 公共平台域                    | Server 公共层，所有产品共享 | 账号、RBAC、刷新令牌、审计、运营商字典                                      | 可被 `hola_` / `admin_` 引用；禁止反向依赖产品表 |
| `hola`  | Hola 产品                     | Hola 产品端                 | 会话、事件、文件、附件、自动化、AI 供应商、Skills/MCP/Agent、项目/任务/资源 | 可引用 `core_`；不直接引用 `admin_`              |
| `admin` | Alpha Admin（Manager）产品    | 管理端                      | 管理员账号、管理员角色绑定；后续管理端专属表                                | 可引用 `core_` 与经批准只读查询 `hola_`          |
| `dsh`   | DeepSeek Harness 插件命名空间 | 外部持久化插件契约          | `dsh_sessions`、`dsh_session_events`                                        | 仅插件使用；业务表不新增 `dsh_` 前缀             |
| （无）  | 官网 Website                  | 静态站点，无数据库          | —                                                                           | 如未来需要建表，先立项定义 scope                 |

> 命名空间保留：`__*` 为数据库/迁移系统保留（如 `__drizzle_migrations`），业务表禁止使用。

## 4. 表名命名规则

### 4.1 总模板

```text
<scope>_<entity>                        实体表（多个记录）
<scope>_<parent_singular>_<child_plural> 子实体 / 关系表
```

- 全部小写 ASCII `snake_case`；只使用字母、数字、下划线，数字不作为首字符。
- 业务表名必须是**复数名词**；关系/子表必须是**父实体单数 + 子实体复数**。
- 建议总长度 ≤ 40 字符（硬上限 64）；禁止 SQL 保留字作为完整表名或前缀。
- 禁止：无 scope 前缀的业务表、`openbot_*` 等历史品牌前缀、`tmp_`/`test_`/`backup_` 生产表、无意义缩写。
- 批准缩写白名单：`ai`、`mcp`、`dsh`、`rbac`、`id`、`url`、`ip`；其他缩写需评审。
- 产品名只出现一次：`hola_hola_sessions` 非法。

### 4.2 实体表示例

| 场景            | 正确                | 错误                                  |
| --------------- | ------------------- | ------------------------------------- |
| Hola 会话       | `hola_sessions`     | `sessions`、`hola_hola_sessions`      |
| 公共用户        | `core_users`        | `users`、`hola_users`                 |
| 管理端账号      | `admin_managers`    | `managers`、`core_managers`（已确认） |
| Hola 供应商     | `hola_ai_providers` | `ai_providers`、`hola_providers`      |
| 外部 Harness 表 | `dsh_sessions`      | `hola_dsh_sessions`                   |

### 4.3 子实体 / 关系表示例

| 结构         | 示例                                                                                            | 说明                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 父实体子实体 | `hola_session_events`、`hola_session_files`、`hola_session_attachments`、`hola_automation_runs` | `session` / `automation` 单数 + 子集合复数                             |
| 多对多关联   | `core_user_roles`、`core_role_permissions`、`admin_manager_roles`、`hola_session_agents`        | 左侧父实体单数 + 右侧目标复数                                          |
| 子实体嵌套   | `hola_ai_provider_models`                                                                       | 父 `ai_provider` 单数 + `models` 复数；评审可选 `hola_provider_models` |

### 4.4 列名、索引与约束命名

| 对象                  | 规则                                                     | 示例                                                         |
| --------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| 主键                  | 统一 `id`；关联表用联合主键（如 `session_id, agent_id`） | `id`、`session_id`                                           |
| 外键列                | `<引用实体单数>_id`；语义角色可加前缀                    | `owner_id`、`session_id`、`provider_id`、`assignee_agent_id` |
| 时间列                | `created_at`、`updated_at`、`deleted_at`、`*_at`         | `last_login_at`、`expires_at`                                |
| 布尔列                | 新表统一 `is_<形容词>` 或语义开关 `enabled`；存量不强制  | 新表 `is_default`、`is_pinned`                               |
| JSON 列               | 语义名，不加 `_json` 后缀                                | `config`、`compat`、`payload`、`metadata`、`modalities`      |
| 唯一索引              | `<table>_<purpose>_uq` 或 `<table>_<cols>_uq`            | `core_users_email_uq`                                        |
| 普通索引              | `<table>_<purpose>_idx`                                  | `hola_sessions_owner_idx`                                    |
| 外键约束              | `<table>_<ref>_fk`（Drizzle 自动生成）                   | `hola_sessions_owner_id_fk`                                  |
| 更新时间触发器        | `trg_<table>_updated_at`                                 | `trg_hola_sessions_updated_at`                               |
| DSH 插件内部索引/约束 | 保持上游/插件现有命名，不纳入强制后缀规则                | `dsh_sessions_owner`                                         |

### 4.5 数据约定（与命名配套）

- 所有业务表默认带 `created_at`、`updated_at`（MySQL `timestamp`；SQLite/D1 epoch 毫秒 + `updated_at` 触发器）。
- 软删除表统一使用 `deleted_at`；读取默认过滤 `deleted_at IS NULL`。
- 用户归属列统一 `owner_id`（取 JWT `sub`）；多态关联使用 `<subject>_kind` + `<subject>_id`（如 `refresh_tokens.subject_kind/subject_id`），不建物理外键但必须在文档中说明。
- 密码/令牌/密钥不存明文；字段命名需让用途一眼可辨（`password_hash`、`token_hash`、`api_key_cipher`）。
- D1 与 MySQL 表名保持一致（仅去掉 `dsh_` 外部表）；SQLite/D1 触发器命名保持一致。

## 5. 存量表归属与目标名（评审通过，已执行）

> 本表记录评审结论与执行结果：18 张需改名表已通过 MySQL 迁移 `0015_scope_rename.sql`、本地 SQLite 启动迁移与 D1 迁移完成重命名；7 张 `hola_*` 与 2 张 `dsh_*` 保持不变。
> `归属` 列中「公共」表示跨产品可复用/共享。

| 现表名                     | Scope   | 产品/模块归属          | 是否公共         | 建议目标名                         | 说明                                                    |
| -------------------------- | ------- | ---------------------- | ---------------- | ---------------------------------- | ------------------------------------------------------- |
| `users`                    | `core`  | 公共身份               | 是               | `core_users`                       | 产品注册账号，被全部产品使用                            |
| `refresh_tokens`           | `core`  | 公共认证               | 是               | `core_refresh_tokens`              | `user` / `manager` 多态令牌                             |
| —（v0.72.0 新增）          | `core`  | 公共认证               | 是               | `core_email_verifications`         | 邮箱 6 位码与一次性验证链接凭据                         |
| —（v0.72.0 新增）          | `core`  | 公共认证               | 是               | `core_oauth_identities`            | Google/GitHub 身份与产品用户绑定                        |
| —（v0.72.0 新增）          | `core`  | 公共认证               | 是               | `core_oauth_tickets`               | OAuth 回调一次性登录票据                                |
| `roles`                    | `core`  | 公共 RBAC              | 是               | `core_roles`                       | 用户与管理员共用角色目录                                |
| `permissions`              | `core`  | 公共 RBAC              | 是               | `core_permissions`                 | 权限点目录                                              |
| `role_permissions`         | `core`  | 公共 RBAC              | 是               | `core_role_permissions`            | 角色-权限关联                                           |
| `user_roles`               | `core`  | 公共 RBAC              | 是               | `core_user_roles`                  | 产品用户-角色关联                                       |
| `audit_logs`               | `core`  | 公共审计               | 是               | `core_audit_logs`                  | 多态 actor/target                                       |
| `operators`                | `core`  | 公共业务字典（运营商） | 是               | `core_operators`                   | 建议放 core；若评审认为归管理端，可改 `admin_operators` |
| `managers`                 | `admin` | 管理端账号             | 否（管理端专属） | `admin_managers`                   | 与 `users` 分离的管理员账号；备选 `core_managers`       |
| `manager_roles`            | `admin` | 管理端 RBAC            | 否（管理端专属） | `admin_manager_roles`              | 管理员-角色关联；备选 `core_manager_roles`              |
| `hola_sessions`            | `hola`  | Hola 会话              | 否               | `hola_sessions`（不变）            | 产品会话主表                                            |
| `hola_session_events`      | `hola`  | Hola 会话              | 否               | `hola_session_events`（不变）      | 事件日志                                                |
| `hola_session_files`       | `hola`  | Hola 会话              | 否               | `hola_session_files`（不变）       | 上传文件                                                |
| `hola_session_attachments` | `hola`  | Hola 会话              | 否               | `hola_session_attachments`（不变） | 附件索引                                                |
| `hola_session_agents`      | `hola`  | Hola 会话              | 否               | `hola_session_agents`（不变）      | 会话-Agent 关联                                         |
| `hola_automations`         | `hola`  | Hola 自动化            | 否               | `hola_automations`（不变）         | 定时规则                                                |
| `hola_automation_runs`     | `hola`  | Hola 自动化            | 否               | `hola_automation_runs`（不变）     | 执行记录                                                |
| `openbot_projects`         | `hola`  | Hola 项目              | 否               | `hola_projects`                    | 历史 `openbot_` 品牌前缀改为 `hola_`                    |
| `openbot_tasks`            | `hola`  | Hola 任务              | 否               | `hola_tasks`                       | 同上                                                    |
| `openbot_resources`        | `hola`  | Hola 资源              | 否               | `hola_resources`                   | 同上                                                    |
| `ai_providers`             | `hola`  | Hola 供应商            | 否               | `hola_ai_providers`                | `owner_id=NULL` 仅表示部署级供应商，仍是 Hola 数据      |
| `provider_models`          | `hola`  | Hola 供应商            | 否               | `hola_ai_provider_models`          | 父实体 `ai_provider` + 子实体 `models`                  |
| `skills`                   | `hola`  | Hola 扩展资产          | 否               | `hola_skills`                      | 当前仅 Hola 资产库/插件中心使用                         |
| `mcp_servers`              | `hola`  | Hola 扩展资产          | 否               | `hola_mcp_servers`                 | 当前仅 Hola 使用                                        |
| `agents`                   | `hola`  | Hola 扩展资产          | 否               | `hola_agents`                      | 当前仅 Hola 会话/任务使用                               |
| `dsh_sessions`             | `dsh`   | Harness 插件           | 外部             | `dsh_sessions`（不变）             | 插件契约命名空间，不纳入产品改名                        |
| `dsh_session_events`       | `dsh`   | Harness 插件           | 外部             | `dsh_session_events`（不变）       | 同上                                                    |

统计：27 张表 → 9 张保持不变（7 张 `hola_*` + 2 张 `dsh_*`），18 张进入候选重命名（其中 15 张无前缀 + 3 张 `openbot_*`）。

后续新增表示例：`hola_workspaces`（v0.69.2，Hola 云端个人/工作目录，scope `hola`，非公共）、`hola_templates`（v0.73.0，四场景模版，scope `hola`，非公共）。

### 4.1 Hub 平台专属 scope（`hub_`）

v0.73.0 引入 `hub_` 作为官方验证应用与需求池的公共平台 scope，与 `core_` / `hola_` / `admin_` / `dsh_` 并列：

| 表                         | 归属         | 说明                                                  |
| -------------------------- | ------------ | ----------------------------------------------------- |
| `hub_assets`               | Hub 公共目录 | 已发布资产对外可读；草稿与被驳回资产仅作者/管理员可见 |
| `hub_asset_versions`       | Hub 资产版本 | 语义化版本与校验和                                    |
| `hub_asset_reviews`        | Hub 审核     | `reviewer_id` 指向 `admin_managers.id`                |
| `hub_installations`        | Hub 个人安装 | `owner_id` 指向 `core_users.id`，锁定版本             |
| `hub_requirements`         | Hub 需求池   | 平台/模块/状态/优先级与 PRD 关联                      |
| `hub_requirement_votes`    | Hub 需求投票 | `(requirement_id, user_id)` 主键                      |
| `hub_requirement_comments` | Hub 需求评论 | user / manager 多态作者                               |

### 5.1 跨 Scope 依赖说明

- `core_users.operator_id → core_operators.id`：共用 `core`，无跨 scope 依赖。
- 若评审选择 `admin_managers` / `admin_manager_roles`，则 `admin_managers` 引用 `core_roles.code`（admin → core，允许），`core_users` 不引用 admin 表。
- `hola_*` 只引用 `core_*` 与 `hola_*`；`admin_*` 可只读统计 `hola_*`（管理端查询），但 `hola_*` 不反向引用 admin。
- `dsh_sessions` / `dsh_session_events` 独立命名空间，不与 `hola_*` 建物理外键。

## 6. 迁移与落地路径（分阶段）

### Phase 0：评审与冻结（当前）

- 评审本文档，确认 scope 代码、归属矩阵、目标名与命名规则。
- **立即生效**：新增表必须先按规范命名并通过评审；禁止新增无前缀业务表。
- 存量 18 张表已按评审结论完成重命名（2026-12-24）。

### Phase 1：代码与文档准备（不破坏数据）

- 在代码中引入表名映射常量/别名层（Drizzle schema 表名与文档、导出脚本保持同步）；把 `schema.mysql.ts` / `schema.sqlite.ts` / `d1/schema.sql` 的表名变更集中在一个迁移批次。
- 先在开发/测试环境验证 MySQL 迁移、SQLite 新库创建、D1 schema 与 `export-d1-data.ts` 导出脚本。
- 更新 `docs/database/03-tables.md`、`02-er-diagrams.md`、`05-module-mapping.md`、`09-online-d1-state.md`。

### Phase 2：数据表物理重命名

- 按 scope 分批迁移（建议顺序：`core_*` → `admin_*` → `hola_*` 遗留/资产），每批一个迁移：
  - MySQL：`RENAME TABLE` / 迁移 SQL + 重建/校验外键、索引、触发器；保留兼容视图（旧表名只读/可写代理）一个发布周期用于回滚。
  - 本地 SQLite：`ALTER TABLE ... RENAME TO` 或重建新版本内嵌 schema（本地数据由桌面运行时迁移/确保幂等）。
  - D1：重建 `d1/schema.sql`，对线上库执行表重命名/新建表并迁移数据；重新跑 `export-d1-data.ts` 校验。
- 更新所有 service/route/测试/文档，确保 SQL 不再出现旧表名。
- 旧表名在 `docs/database/` 标记为 deprecated，兼容视图到期后删除。

### Phase 3：治理固化

- CI 文档一致性测试扩展：校验 schema 表名必须满足 `<scope>_` 前缀白名单与复数规则、新增表必须出现在归属矩阵与 `03-tables.md`。
- PR 模板增加「数据表评审」检查：
  - [ ] 新表名符合 `<scope>_<entity>` / `<scope>_<parent>_<child>` 模板
  - [ ] 已明确 Scope（core/hola/admin/dsh）与是否公共
  - [ ] 外键、索引、触发器、软删除、时间列符合规范
  - [ ] 已更新 `docs/database/` 与迁移脚本（MySQL/SQLite/D1）
- 新增表提案模板（放在 PR 描述中）：表名、scope、归属产品/模块、读写 service、关系、索引/FK、数据保留与权限说明、迁移与回滚方案。

## 7. 评审决策结论（已确认）

以下选项已确认并执行：

1. **Scope 前缀**：已确认使用 `core_` / `hola_` / `admin_` / `dsh_`（A 方案）。
2. **`operators` 归属**：已确认 `core_operators`（公共业务字典）。
3. **`managers` / `manager_roles` 归属**：已确认 `admin_managers` / `admin_manager_roles`（管理端专属）。
4. **供应商模型表命名**：已确认 `hola_ai_providers` + `hola_ai_provider_models`（父子一致）。
5. **存量重命名时机**：已确认本版本一次性完成 18 张表重命名（B 方案）。
6. **`openbot_*` 历史前缀**：已统一改为 `hola_projects` / `hola_tasks` / `hola_resources`；API 路径 `/openbot/*` 保持不变（仅表名治理）。
7. **列名存量**：已确认仅表名强制治理，列名规则用于新表与重命名表（A 方案，不做存量列名迁移）。

## 8. 边界与后续

- 已完成：18 张表重命名；MySQL 迁移 `0015_scope_rename.sql`；SQLite 启动迁移 `sqlite-legacy-migration.ts`；D1 线上迁移与新 `d1/schema.sql`。
- 保持不变：`/sessions`、`/openbot/*`、`/manager/*` API 路径与协议；`dsh_sessions` / `dsh_session_events` 外部插件表名。
- 后续：新增表必须符合本文规范并通过一致性测试；旧表名仅保留在本文迁移记录中，不再出现在 schema 与 SQL 中。
