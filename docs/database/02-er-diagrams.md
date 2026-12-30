# ER 关系图

> 图中所有关系基于 Drizzle schema 的物理外键；`core_refresh_tokens` 与 `core_audit_logs` 为多态关联，没有物理外键，单独用说明表示。

## 1. 全局关系总览

```mermaid
erDiagram
  core_operators ||--o{ core_users : "1:N (operator_id, SET NULL)"
  core_users ||--o{ core_user_roles : "1:N (CASCADE)"
  core_roles ||--o{ core_user_roles : "1:N (CASCADE)"
  core_roles ||--o{ core_role_permissions : "1:N (CASCADE)"
  core_permissions ||--o{ core_role_permissions : "1:N (CASCADE)"
  admin_managers ||--o{ admin_manager_roles : "1:N (CASCADE)"
  core_roles ||--o{ admin_manager_roles : "1:N (CASCADE)"

  core_users ||--o{ hola_projects : "1:N (CASCADE)"
  core_users ||--o{ hola_workspaces : "1:N (CASCADE)"
  core_users ||--o{ hola_sessions : "1:N (CASCADE)"
  hola_projects |o--o{ hola_sessions : "0..1:N (project_id, SET NULL)"
  hola_sessions ||--o{ hola_session_events : "1:N (CASCADE)"
  hola_sessions ||--o{ hola_session_files : "1:N (CASCADE)"
  hola_sessions ||--o{ hola_session_attachments : "1:N (CASCADE)"
  hola_sessions ||--o{ hola_session_agents : "1:N (CASCADE)"
  hola_agents ||--o{ hola_session_agents : "1:N (CASCADE)"

  core_users |o--o{ hola_ai_providers : "0..1:N (owner_id, CASCADE)"
  hola_ai_providers ||--o{ hola_ai_provider_models : "1:N (CASCADE)"

  core_users ||--o{ hola_skills : "1:N (CASCADE)"
  core_users ||--o{ hola_mcp_servers : "1:N (CASCADE)"
  core_users ||--o{ hola_agents : "1:N (CASCADE)"
  hola_projects |o--o{ hola_tasks : "0..1:N (project_id, SET NULL)"
  hola_agents |o--o{ hola_tasks : "0..1:N (assignee_agent_id, SET NULL)"
  hola_projects |o--o{ hola_resources : "0..1:N (project_id, SET NULL)"
  core_users ||--o{ hola_automations : "1:N (CASCADE)"
  hola_automations ||--o{ hola_automation_runs : "1:N (CASCADE)"

  dsh_sessions ||--o{ dsh_session_events : "1:N (CASCADE, 仅 MySQL/SQLite)"
  hola_sessions }o..o| dsh_sessions : "软映射 session- 前缀去前缀，无 FK"

  core_roles {
    varchar code PK
    varchar name
    enum scope "user|manager|both"
  }
  core_permissions {
    varchar code PK
    varchar name
  }
  core_users {
    varchar id PK
    varchar email UK
    varchar password_hash
    varchar operator_id FK
    enum status "active|disabled"
  }
  admin_managers {
    varchar id PK
    varchar email UK
    varchar password_hash
    enum status "active|disabled"
  }
  core_operators {
    varchar id PK
    varchar code UK
    varchar name
    enum status "active|disabled"
  }
  hola_sessions {
    varchar id PK
    varchar owner_id FK
    varchar project_id FK
    varchar title
    enum status "active|archived"
    timestamp deleted_at
  }
  hola_session_events {
    bigint id PK
    varchar session_id FK
    int seq
    varchar type
    json payload
    timestamp_3 created_at
  }
  hola_ai_providers {
    varchar id PK
    varchar owner_id FK
    enum kind "openai|anthropic|deepseek|custom"
    text api_key_cipher
    boolean is_default
  }
  hola_ai_provider_models {
    varchar id PK
    varchar provider_id FK
    varchar model
    int position
  }
  hola_projects {
    varchar id PK
    varchar owner_id FK
    varchar name
    varchar path
  }
  hola_agents {
    varchar id PK
    varchar owner_id FK
    varchar name
  }
  hola_skills {
    varchar id PK
    varchar owner_id FK
    varchar name
  }
  hola_mcp_servers {
    varchar id PK
    varchar owner_id FK
    varchar name
  }
  hola_automations {
    varchar id PK
    varchar owner_id FK
    varchar title
  }
  hola_automation_runs {
    varchar id PK
    varchar automation_id FK
    enum status "success|error"
  }
  core_refresh_tokens {
    varchar id PK
    enum subject_kind "user|manager"
    varchar subject_id "多态，无 FK"
    char token_hash UK
  }
  core_audit_logs {
    varchar id PK
    enum actor_kind "user|manager|system"
    varchar actor_id "多态，无 FK"
    varchar action
  }
  dsh_sessions {
    varchar id PK
    varchar user_id "Harness 用户作用域"
    varchar owner_id "写租约持有者"
    datetime_3 owner_locked_at
    bigint revision
  }
  dsh_session_events {
    varchar session_id PK
    int seq PK
    json event
  }
```

## 2. 身份、运营商与 RBAC 域

```mermaid
erDiagram
  core_operators ||--o{ core_users : "归属运营商（SET NULL）"
  core_users ||--o{ core_user_roles : "用户角色"
  core_roles ||--o{ core_user_roles : "角色被分配"
  core_roles ||--o{ core_role_permissions : "角色权限"
  core_permissions ||--o{ core_role_permissions : "权限被授予"
  admin_managers ||--o{ admin_manager_roles : "管理员角色"
  core_roles ||--o{ admin_manager_roles : "角色被分配"
  core_users ||--o{ core_refresh_tokens : "subject_kind=user（逻辑）"
  admin_managers ||--o{ core_refresh_tokens : "subject_kind=manager（逻辑）"
  admin_managers ||--o{ core_audit_logs : "actor_kind=manager（逻辑）"

  core_operators {
    varchar id PK
    varchar code UK
    varchar name
    varchar contact_name
    varchar contact_email
    varchar contact_phone
    varchar description
    enum status "active|disabled"
    timestamp created_at
    timestamp updated_at
  }
  core_users {
    varchar id PK
    varchar email UK
    varchar password_hash
    varchar display_name
    varchar avatar_url
    enum status "active|disabled"
    varchar operator_id FK
    timestamp email_verified_at
    timestamp last_login_at
  }
  admin_managers {
    varchar id PK
    varchar email UK
    varchar password_hash
    varchar display_name
    enum status "active|disabled"
    timestamp last_login_at
  }
  core_roles {
    varchar code PK
    varchar name
    varchar description
    enum scope "user|manager|both"
    timestamp created_at
  }
  core_permissions {
    varchar code PK
    varchar name
    varchar description
    timestamp created_at
  }
  core_role_permissions {
    varchar role_code PK
    varchar permission_code PK
  }
  core_user_roles {
    varchar user_id PK
    varchar role_code PK
    timestamp assigned_at
  }
  admin_manager_roles {
    varchar manager_id PK
    varchar role_code PK
    timestamp assigned_at
  }
  core_refresh_tokens {
    varchar id PK
    enum subject_kind PK "user|manager"
    varchar subject_id "无物理 FK"
    char token_hash UK
    timestamp expires_at
    timestamp revoked_at
    varchar user_agent
    varchar ip
    timestamp created_at
  }
  core_audit_logs {
    varchar id PK
    enum actor_kind "user|manager|system"
    varchar actor_id
    varchar action
    varchar target_kind
    varchar target_id
    json metadata
    varchar ip
    timestamp created_at
  }
```

说明：

- `core_roles.scope` 决定角色适用范围：`user` 只能分给 `core_user_roles`，`manager` 只能分给 `admin_manager_roles`，`both` 两处都可用（`assertAssignableRoles` 校验）。
- `core_refresh_tokens` 没有 `user_id` / `manager_id` 物理外键，靠 `(subject_kind, subject_id)` 多态引用；刷新时校验 hash、未撤销、未过期，并撤销旧 token 后签发新 token。
- `core_audit_logs` 的 `actor_kind + actor_id` 与 `target_kind + target_id` 同样是多态字段，`metadata` 存操作明细 JSON。

## 3. Hola 会话域

```mermaid
erDiagram
  core_users ||--o{ hola_sessions : "owner_id (CASCADE)"
  hola_projects |o--o{ hola_sessions : "project_id (SET NULL)"
  hola_sessions ||--o{ hola_session_events : "事件日志 (CASCADE)"
  hola_sessions ||--o{ hola_session_files : "上传文件 (CASCADE)"
  hola_sessions ||--o{ hola_session_attachments : "附件索引 (CASCADE)"
  hola_sessions ||--o{ hola_session_agents : "会话成员 Agent (CASCADE)"
  hola_agents ||--o{ hola_session_agents : "agent_id (CASCADE)"

  hola_sessions {
    varchar id PK
    varchar owner_id FK
    varchar title
    varchar provider_kind
    varchar model
    varchar reasoning_effort
    int context_window
    int max_output
    varchar project_id FK
    varchar workspace_dir
    enum permission_preset "read-only|workspace-write|full-access"
    boolean plan_mode
    text plan_document
    enum plan_status "pending|approved|rejected|dismissed"
    text goal_text
    enum goal_status "active|paused"
    enum status "active|archived"
    boolean pinned
    timestamp deleted_at
    timestamp created_at
    timestamp updated_at
  }
  hola_session_events {
    bigint id PK
    varchar session_id FK
    int seq "与 session_id 唯一"
    varchar type
    json payload
    timestamp_3 created_at
  }
  hola_session_files {
    varchar id PK
    varchar session_id FK
    varchar name
    varchar mime_type
    int size
    longtext content "base64"
    timestamp created_at
  }
  hola_session_attachments {
    varchar id PK
    varchar session_id FK
    varchar name
    varchar path "file:【id】 / 外部路径"
    enum kind "file|image|link"
    bigint size
    timestamp created_at
  }
  hola_session_agents {
    varchar session_id PK
    varchar agent_id PK
    timestamp created_at
  }
```

要点：

- `hola_sessions` 是产品会话元数据；`plan_mode/plan_document/plan_status`、`goal_text/goal_status`、`pinned`、`deleted_at` 是后续迭代追加的字段。
- `hola_session_events` 同时承载聊天帧落库、工具调用/结果、Plan 通知、反馈等事件；`chat/feedback` 事件不进入历史消息与模型上下文。
- `hola_session_files` 同时存文件字节（base64）与元信息；`hola_session_attachments` 存会话里引用的附件索引（可指向 `file:<fileId>` 或外部路径）。
- 软删除：`DELETE /sessions/:id` 与批量删除只设置 `deleted_at` 并清理托管工作区，不物理删除行。

## 4. 供应商与模型域

```mermaid
erDiagram
  core_users |o--o{ hola_ai_providers : "owner_id 可空（NULL=部署级, CASCADE）"
  hola_ai_providers ||--o{ hola_ai_provider_models : "provider_id (CASCADE)"

  hola_ai_providers {
    varchar id PK
    varchar owner_id FK
    enum kind "openai|anthropic|deepseek|custom"
    varchar label
    varchar base_url
    text api_key_cipher "AES-256-GCM, 只写"
    varchar model "默认模型"
    int context_window
    int max_output
    boolean reasoning
    varchar api_key_env
    varchar vendor_id
    json compat
    int priority
    boolean is_default
    boolean enabled
    timestamp created_at
    timestamp updated_at
  }
  hola_ai_provider_models {
    varchar id PK
    varchar provider_id FK
    varchar model "请求 id"
    int position "选择器顺序"
    int context_window
    int max_output
    decimal input_price "USD / 1M tokens"
    decimal output_price "USD / 1M tokens"
    boolean enabled
    json modalities "text|image|video|audio 数组"
    timestamp created_at
    timestamp updated_at
  }
```

要点：

- `hola_ai_providers.owner_id` 为 nullable：`NULL` 表示部署级共享供应商；普通用户供应商按 `owner_id` 隔离。
- `api_key_cipher` 只写：创建/更新时加密落库，API 响应只返回 `hasApiKey`。
- 模型目录默认按 `position` 排序；`hola_ai_providers.model` 为默认模型，且应存在于 `hola_ai_provider_models` 中（默认模型恒排首位）。

## 5. OpenBot 工作区、扩展与自动化域

```mermaid
erDiagram
  core_users ||--o{ hola_projects : "owner_id (CASCADE)"
  core_users ||--o{ hola_workspaces : "owner_id (CASCADE)"
  core_users ||--o{ hola_skills : "owner_id (CASCADE)"
  core_users ||--o{ hola_mcp_servers : "owner_id (CASCADE)"
  core_users ||--o{ hola_agents : "owner_id (CASCADE)"
  core_users ||--o{ hola_tasks : "owner_id (CASCADE)"
  core_users ||--o{ hola_resources : "owner_id (CASCADE)"
  core_users ||--o{ hola_automations : "owner_id (CASCADE)"
  hola_projects |o--o{ hola_tasks : "project_id (SET NULL)"
  hola_agents |o--o{ hola_tasks : "assignee_agent_id (SET NULL)"
  hola_projects |o--o{ hola_resources : "project_id (SET NULL)"
  hola_automations ||--o{ hola_automation_runs : "automation_id (CASCADE)"

  hola_projects {
    varchar id PK
    varchar owner_id FK
    varchar name
    varchar path "(owner_id,path) 唯一"
    varchar description
    enum status "active|archived"
    timestamp created_at
    timestamp updated_at
  }
  hola_workspaces {
    varchar id PK
    varchar owner_id FK
    varchar name
    varchar path "(owner_id,path) 唯一"
    varchar parent_path
    enum kind "personal|directory|session"
    timestamp created_at
    timestamp updated_at
  }
  hola_tasks {
    varchar id PK
    varchar owner_id FK
    varchar project_id FK
    varchar assignee_agent_id FK
    varchar title
    text description
    enum status "todo|doing|done|blocked"
    enum priority "low|medium|high"
    timestamp due_at
    timestamp created_at
    timestamp updated_at
  }
  hola_resources {
    varchar id PK
    varchar owner_id FK
    varchar project_id FK
    varchar name
    enum kind "file|link|note"
    varchar location
    varchar description
    timestamp created_at
    timestamp updated_at
  }
  hola_skills {
    varchar id PK
    varchar owner_id FK
    varchar name
    enum source "builtin|local|registry"
    json config
    boolean enabled
    timestamp created_at
    timestamp updated_at
  }
  hola_mcp_servers {
    varchar id PK
    varchar owner_id FK
    varchar name
    enum transport "stdio|http|sse"
    json config
    boolean enabled
    timestamp created_at
    timestamp updated_at
  }
  hola_agents {
    varchar id PK
    varchar owner_id FK
    varchar name
    varchar description
    json config
    boolean enabled
    timestamp created_at
    timestamp updated_at
  }
  hola_automations {
    varchar id PK
    varchar owner_id FK
    varchar title
    text prompt
    int interval_minutes
    boolean enabled
    timestamp last_run_at
    timestamp next_run_at
    timestamp created_at
    timestamp updated_at
  }
  hola_automation_runs {
    varchar id PK
    varchar automation_id FK
    enum status "success|error"
    text message
    timestamp created_at
  }
```

要点：

- `hola_projects.path` / `hola_workspaces.path` 为 `varchar(700)`：为 `(owner_id, path)` 唯一索引在 utf8mb4 下不超 InnoDB 3072 字节上限而设。
- `hola_workspaces` 仅在云端 D1 启用，用来持久化个人目录、工作目录与会话默认目录，按 `owner_id` 隔离。
- `hola_skills` / `hola_mcp_servers` / `hola_agents` 均按 `(owner_id, name)` 唯一。
- `hola_automations` 与应用内 30 秒扫描器配合；每次运行写入 `hola_automation_runs`。

## 6. Harness 日志层与产品层的映射

```mermaid
erDiagram
  dsh_sessions ||--o{ dsh_session_events : "session_id (CASCADE)"
  hola_sessions }o..o| dsh_sessions : "session-<uuid> 去前缀同步，无 FK"

  dsh_sessions {
    varchar id PK "session-<id>"
    json header "cwd/createdAt 等"
    int inherited_event_count
    int event_count
    bigint revision
    varchar owner_id "写租约持有者"
    datetime_3 owner_locked_at "租约时间"
    varchar user_id "COLAX_USER_SCOPE 用户作用域"
    timestamp created_at
    timestamp updated_at
  }
  dsh_session_events {
    varchar session_id PK
    int seq PK
    json event
    timestamp created_at
  }
```

- `dsh_sessions.id` 形如 `session-<holaSessionId>`；产品层 `syncHarnessSessions()` 同步时去掉 `session-` 前缀，把 `header.cwd` 作为 `workspace_dir` 写入 `hola_sessions`。
- `owner_id` + `owner_locked_at` 是写租约；`user_id` 是所有查询的隔离条件（`COLAX_USER_SCOPE`），没有用户作用域的 Host 不提供会话。
- 该层仅存在于 MySQL 与桌面本地 SQLite；Cloudflare D1 不迁移这两张表，边缘对话事件只写 `hola_session_events`。
