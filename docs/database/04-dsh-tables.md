# Harness 日志层表（dsh_sessions / dsh_session_events）

这两张表**不归 Drizzle 管理**，由 Harness 持久化插件在挂载时自建：

- 云端 MySQL：`apps/hola/harness-plugins/session-persistence-mysql/src/index.ts`
- 桌面本地 SQLite：`apps/hola/harness-plugins/session-persistence-sqlite/src/store.ts`
- Cloudflare D1：**不存在**（边缘运行时用 `worker/edge-chat.ts` 直连模型 API，只写 `hola_session_events`）

## 1. 建表与驱动差异

| 项目            | MySQL                               | 本地 SQLite                     |
| --------------- | ----------------------------------- | ------------------------------- |
| 建表时机        | 宿主挂载插件时 `ensureSchema(pool)` | Store 构造函数 `ensureSchema()` |
| 会话头 `header` | `json`                              | `text`（JSON 字符串）           |
| 事件 `event`    | `json`                              | `text`（JSON 字符串）           |
| 时间字段        | `timestamp` / `datetime(3)`         | `integer` epoch 毫秒            |
| 会话主键        | `varchar(191)`                      | `text`                          |
| 事件主键        | `(session_id, seq)`                 | `(session_id, seq)`             |
| 用户作用域索引  | `dsh_sessions_user_updated`         | 同名索引                        |
| 写租约列        | `owner_id`、`owner_locked_at`       | 同名列（毫秒整数）              |

DDL（MySQL 版本）：

```sql
CREATE TABLE IF NOT EXISTS dsh_sessions (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  header JSON NOT NULL,
  inherited_event_count INT UNSIGNED NOT NULL DEFAULT 0,
  event_count INT UNSIGNED NOT NULL DEFAULT 0,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 1,
  owner_id VARCHAR(191) NULL,
  owner_locked_at DATETIME(3) NULL,
  user_id VARCHAR(191) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX dsh_sessions_owner (owner_id),
  INDEX dsh_sessions_user_updated (user_id, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dsh_session_events (
  session_id VARCHAR(191) NOT NULL,
  seq INT UNSIGNED NOT NULL,
  event JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id, seq),
  CONSTRAINT dsh_session_events_session_fk
    FOREIGN KEY (session_id) REFERENCES dsh_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

## 2. 字段说明

### `dsh_sessions`

| 字段                    | MySQL 类型        | 约束 / 默认                                  | 说明                                   |
| ----------------------- | ----------------- | -------------------------------------------- | -------------------------------------- |
| `id`                    | `varchar(191)`    | PK                                           | Harness 会话 id，形如 `session-<uuid>` |
| `header`                | `json`            | NOT NULL                                     | 会话头：`cwd`、`createdAt` 等          |
| `inherited_event_count` | `int unsigned`    | NOT NULL DEFAULT 0                           | 继承事件数                             |
| `event_count`           | `int unsigned`    | NOT NULL DEFAULT 0                           | 已持久化事件数                         |
| `revision`              | `bigint unsigned` | NOT NULL DEFAULT 1                           | 乐观并发 revision                      |
| `owner_id`              | `varchar(191)`    | NULL                                         | 当前写租约持有进程 id                  |
| `owner_locked_at`       | `datetime(3)`     | NULL                                         | 租约获取时间（毫秒）                   |
| `user_id`               | `varchar(191)`    | NOT NULL DEFAULT `''`                        | `COLAX_USER_SCOPE` 写入的用户作用域    |
| `created_at`            | `timestamp`       | NOT NULL DEFAULT CURRENT_TIMESTAMP           | 创建时间                               |
| `updated_at`            | `timestamp`       | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE | 更新时间                               |

### `dsh_session_events`

| 字段         | MySQL 类型     | 约束 / 默认                        | 说明                            |
| ------------ | -------------- | ---------------------------------- | ------------------------------- |
| `session_id` | `varchar(191)` | PK, FK → `dsh_sessions.id` CASCADE | 会话                            |
| `seq`        | `int unsigned` | PK                                 | 会话内递增序号                  |
| `event`      | `json`         | NOT NULL                           | Harness `SessionEvent` 原始事件 |
| `created_at` | `timestamp`    | NOT NULL DEFAULT CURRENT_TIMESTAMP | 写入时间                        |

## 3. 并发与用户隔离机制

1. **写租约**：`open(id, 'write')` 通过原子 `UPDATE dsh_sessions SET owner_id=?, owner_locked_at=? WHERE id=? AND (owner_id IS NULL OR owner_locked_at < ?)` 抢占写权限；租约过期后可被其他进程接管。
2. **批量 checkpoint**：Host 在内存收集事件后按 checkpoint 批量 `INSERT INTO dsh_session_events (session_id, seq, event) VALUES ?`，同时更新 `event_count` / `revision` / `updated_at`。
3. **用户作用域**：`COLAX_USER_SCOPE=<userId>` 注入 `user_id`；插件对外提供的 `list / stat / open / create / read / write` 全部带 `user_id = ?` 条件。没有 scope 的登录门 Host 不提供任何会话。
4. **物理隔离**：每用户独立 `dsh web` 进程 + 独立 `DSH_HOME`（`.dsh/core_users/<userId>`），防止进程全局的 workspace registry / projection cache 串用户。

## 4. 与产品表 `hola_sessions` 的关系

- 两张表**没有外键**；`hola_sessions` 是产品层元数据（标题、项目、模型、Plan/Goal、Pin、软删等），`dsh_sessions` 是 Harness 日志层。
- M3 最小映射由 `apps/server/src/servers/widgets/session/session.service.ts` 的 `syncHarnessSessions()` 完成：
  1. 查询 `dsh_sessions WHERE user_id = ?`；
  2. 去掉 id 前缀 `session-` 得到 `holaId`；
  3. 若 `hola_sessions` 不存在同 id 行，则插入产品会话（标题固定「Harness 会话」，`workspace_dir` 取 `header.cwd`，`created_at` 取 `header.createdAt`）。
- 该同步是**尽力而为**：`dsh_sessions` 不存在或查询失败时静默降级，不影响产品会话列表。
- 边缘 D1 部署不含这两张表，`syncHarnessSessions()` 查询失败会被 catch 忽略，产品会话仍正常读写。
