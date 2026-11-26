# API（v0.0.1 / M1）

Base URL：本地 `http://localhost:3000`；生产由网关统一代理。

所有响应为 JSON。错误统一为：

```json
{ "error": { "code": "SOME_CODE", "message": "human readable", "details": {} } }
```

## 认证（产品端 users）

| 方法 | 路径             | 说明                           | 限流                   |
| ---- | ---------------- | ------------------------------ | ---------------------- |
| POST | `/auth/register` | 邮箱注册，自动分配 `user` 角色 | 5 次 / 分钟 / IP+邮箱  |
| POST | `/auth/login`    | 邮箱密码登录                   | 10 次 / 分钟 / IP+邮箱 |
| POST | `/auth/refresh`  | 刷新令牌轮换（旧令牌立即失效） | 30 次 / 分钟 / IP      |
| POST | `/auth/logout`   | 撤销 refresh token，返回 204   | —                      |
| GET  | `/me`            | 当前用户资料、角色、权限       | —                      |

### 注册

```http
POST /auth/register
Content-Type: application/json

{ "email": "user@example.com", "password": "password-123", "displayName": "Hola" }
```

`201`：

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "Hola",
    "status": "active",
    "avatarUrl": null,
    "createdAt": "2026-11-20T09:00:00.000Z"
  },
  "tokens": {
    "accessToken": "<jwt>",
    "refreshToken": "<opaque>",
    "tokenType": "Bearer",
    "expiresIn": 900
  }
}
```

### 登录 / 刷新

登录返回 `{ user, tokens }`；刷新返回 `{ tokens }`。刷新令牌为一次性轮换，重放旧令牌返回 `401 INVALID_REFRESH_TOKEN`。

### `/me`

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
  ]
}
```

## 会话（用户隔离）

所有 `/sessions` 路由都要求 `Authorization: Bearer <accessToken>`。`owner_id` 取自 JWT 的 `sub`，
**不接受请求体/查询参数传入**；所有查询都带 `owner_id` 条件，其它用户的会话按 404 处理，
不会泄露会话是否存在。

| 方法   | 路径                   | 说明                                                     |
| ------ | ---------------------- | -------------------------------------------------------- |
| GET    | `/sessions`            | 当前用户的会话列表，可按 `?status=active\|archived` 过滤 |
| POST   | `/sessions`            | 创建会话 `{ title, providerKind?, model? }`              |
| GET    | `/sessions/:id`        | 会话详情（仅本人）                                       |
| PATCH  | `/sessions/:id`        | 修改 `{ title?, status? }`（仅本人）                     |
| DELETE | `/sessions/:id`        | 删除会话及其事件（仅本人，204）                          |
| GET    | `/sessions/:id/events` | 事件日志（仅本人）                                       |
| POST   | `/sessions/:id/events` | 追加事件 `{ type, payload }`，seq 自动递增（仅本人）     |

## Harness 用户 Host

Harness 上游是单用户进程，因此每个登录用户由 Server 拉起独立的 `dsh web`（独立 `DSH_HOME` +
MySQL `user_id` 作用域）。客户端登录成功后调用本接口，拿到属于自己的 Host 地址并跳转。

| 方法 | 路径            | 说明                                                              |
| ---- | --------------- | ----------------------------------------------------------------- |
| 方法 | 路径            | 说明                                                              |
| ---- | --------------- | ----------------------------------------------------------------- |
| POST | `/hosts/ensure` | 确保当前用户的 Host 正在运行，返回 `{ userId, url, portalUrl }`   |
| GET  | `/hosts/route`  | 供 nginx `auth_request` 调用：读 Cookie 返回 Host 端口响应头      |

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

| 方法  | 路径                        | 权限         | 说明                                              |
| ----- | --------------------------- | ------------ | ------------------------------------------------- |
| GET   | `/manager/users`            | `user:read`  | `{ users, total, page, pageSize }`，含角色        |
| GET   | `/manager/users/:id`        | `user:read`  | `{ user }`，含角色                                |
| PATCH | `/manager/users/:id/status` | `user:write` | `{ status: 'active'\|'disabled' }` → `{ user }`   |
| PUT   | `/manager/users/:id/roles`  | `role:write` | `{ roleCodes: string[] }` → `{ roles }`，全量替换 |

用户归属的产品会话不在管理端返回；管理端只管理账号、状态和角色。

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
避免管理员把自己锁在系统外。所有写操作都会写一条 `audit_logs`。

### 审计日志

| 方法 | 路径                  | 权限         | 说明                                         |
| ---- | --------------------- | ------------ | -------------------------------------------- |
| GET  | `/manager/audit-logs` | `audit:read` | `?action=user.status.update`，按操作前缀筛选 |

`action` 取值：`user.status.update`、`user.roles.update`、`role.create`、`role.update`、
`role.delete`、`manager.create`、`manager.status.update`、`manager.roles.update`。

## 健康检查

| 方法 | 路径       | 说明                                                              |
| ---- | ---------- | ----------------------------------------------------------------- |
| GET  | `/healthz` | 进程存活                                                          |
| GET  | `/readyz`  | 数据库 / Redis 就绪；DB 不可用返回 503，Redis 不可用为 `degraded` |

## 角色与权限（种子数据）

| 角色          | 作用域 | 权限                                                                                      |
| ------------- | ------ | ----------------------------------------------------------------------------------------- |
| `user`        | 产品端 | `session:read`、`session:create`、`session:delete`、`provider:manage`、`extension:manage` |
| `super_admin` | 管理端 | 全部权限                                                                                  |
| `admin`       | 管理端 | `user:*`、`role:*`、`manager:*`、`audit:read`、`provider:read`                            |
| `operator`    | 管理端 | `user:read`、`audit:read`                                                                 |

## 错误码

| code                    | HTTP | 含义                               |
| ----------------------- | ---- | ---------------------------------- |
| `VALIDATION_ERROR`      | 400  | 请求体校验失败（`details.issues`） |
| `INVALID_CREDENTIALS`   | 401  | 邮箱或密码错误                     |
| `INVALID_TOKEN`         | 401  | 访问令牌无效/过期                  |
| `INVALID_REFRESH_TOKEN` | 401  | 刷新令牌无效、过期或已使用         |
| `ACCOUNT_DISABLED`      | 403  | 账号被禁用                         |
| `MISSING_PERMISSION`    | 403  | 缺少权限                           |
| `EMAIL_TAKEN`           | 409  | 邮箱已注册                         |
| `USER_NOT_FOUND`        | 404  | 注册用户不存在                     |
| `MANAGER_NOT_FOUND`     | 404  | 管理员不存在                       |
| `ROLE_NOT_FOUND`        | 400  | 角色标识不存在                     |
| `PERMISSION_NOT_FOUND`  | 400  | 权限码不存在                       |
| `ROLE_SCOPE_MISMATCH`   | 400  | 角色不能分配给该类主体             |
| `ROLE_EXISTS`           | 409  | 角色标识已存在                     |
| `ROLE_BUILTIN_READONLY` | 409  | 内置角色不可修改/删除              |
| `ROLE_IN_USE`           | 409  | 角色仍被分配，不可删除             |
| `RATE_LIMITED`          | 429  | 触发限流                           |
