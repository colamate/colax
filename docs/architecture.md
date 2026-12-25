# 架构说明（v0.0.1）

## 目标

围绕 PRD v0.0.1 交付两端一服务：

- **Hola**（产品端）：Web（`hola.colajs.com`）+ 桌面（Tauri）。
- **Manager**（管理端）：Web（`manager.colajs.com`）。
- **Server**：认证、云端会话、服务商密钥托管、管理端 API。

## 核心决策

| 决策         | 选择                                                                              | 理由                                                                       |
| ------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Harness 集成 | 独立仓库 + 官方 `@deepseek-ai/dsh-*` npm 包，不 fork 上游                         | 上游仍是 developer preview，fork 会带来持续 rebase 与 2.5 万文件的构建负担 |
| 产品端 UI    | React + Vite，作为 DSH **client 插件**挂载到上游 web-app 启动运行时               | 复用 RPC / 流式 / 会话渲染，避免重写连接层                                 |
| 云端会话     | 服务端运行 DSH Host，模型调用在服务端完成，事件经 MySQL `SessionPersistence` 落库 | 密钥不出服务端，天然支持多端与审计                                         |
| 桌面会话     | 桌面运行时按模式选择云端 MySQL 或自研 `@colax/session-persistence-sqlite`         | 同一安装包支持云/本地双存储，账号统一走云端                                |
| 服务端栈     | Fastify + Drizzle + MySQL 8 + Redis 7                                             | 全栈 TypeScript、迁移可控、与 monorepo 契合                                |
| 认证         | 邮箱 + 密码（argon2id）+ JWT access/refresh                                       | PRD 邮件登录最简闭环；验证邮件后续叠加                                     |
| 权限         | 统一 RBAC（managers / users 共用 roles、permissions）                             | 管理端权限与注册用户权限共用模型，避免两套                                 |

## 运行时拓扑

```
浏览器（hola / manager）
        │ HTTPS
        ▼
  Server (Fastify)  ── MySQL 8（core_users / hola_sessions / hola_session_events / RBAC）
        │            └ Redis 7（会话令牌、限流、验证码）
        │ 受信调用 / 反向代理
        ▼
  DSH Host（Node，web profile）
        ├─ 插件层：brand / providers / extensions / session-mysql / cloud-policy
        └─ 模型适配器 → OpenAI / Anthropic / DeepSeek / 自定义
```

桌面端（v0.62.0）：

```
Tauri Shell (Rust)
      ├─ WebView 加载同一份 hola 前端产物（运行时配置 colax.hola.runtime.v1）
      ├─ 云版本：直接连接云端 Server（会话数据写云端 MySQL）
      └─ 本地版本：spawn 随包 Node + Server sidecar（STORAGE_DRIVER=sqlite）
              ├─ 本地 SQLite：<appData>/local-data/hola.sqlite（产品会话 + dsh_sessions）
              ├─ 本地工作区：<appData>/local-data/workspaces
              └─ 云端注册/登录：认证请求与 token 校验走配置的 CLOUD_API_BASE
```

## 仓库边界

- `apps/server`：唯一对外 HTTP API；不直接暴露 DSH Host。
- `apps/hola/harness-plugins/*`：只在 Host 内运行，禁止依赖 `apps/server` 内部实现。
- `packages/contracts`：服务端与前端共享的 zod schema / 类型，是唯一跨端协议来源。
- `apps/hola`（Web 与桌面共享同一份 UI）、`apps/manager`、`apps/website`（静态官网）：只通过 HTTP API 与 Host 客户端协议访问后端。
- `packages/desktop-runtime`：桌面本地运行时依赖聚合包，无业务代码。

依赖方向：`apps → packages`，`packages/contracts ← 无内部依赖`，`harness-plugins → contracts`（可选）。

## 数据模型（M1 落地）

| 表                                                                                                      | 用途                                                                              |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `core_users`                                                                                            | 注册用户（邮箱、密码哈希、状态）                                                  |
| `admin_managers`                                                                                        | 管理端账号                                                                        |
| `core_roles` / `core_permissions` / `core_role_permissions` / `admin_manager_roles` / `core_user_roles` | RBAC                                                                              |
| `hola_sessions`                                                                                         | 会话元数据（owner、标题、模型、状态、`deleted_at` 软删除、时间）                  |
| `hola_session_events`                                                                                   | 追加式事件日志（seq + type + payload），供回放与统计                              |
| `dsh_sessions` / `dsh_session_events`                                                                   | Harness 日志层（插件自建：header + 追加式事件）                                   |
| `hola_ai_providers`                                                                                     | 服务商配置（kind、base_url、加密密钥、模型、上下文/输出、优先级、默认项、作用域） |
| `hola_skills` / `hola_mcp_servers` / `hola_agents`                                                      | 个人扩展配置                                                                      |
| `core_refresh_tokens`                                                                                   | 刷新令牌（可哈希存储，Redis 做失效缓存）                                          |
| `core_audit_logs`                                                                                       | 管理端操作审计                                                                    |

## 多租户与安全边界

v0.0.1 采用 **每用户独立 Harness Host + 会话按用户隔离 + 工具白名单**：

- 云端 profile 默认关闭 bash / 文件系统 / 终端等高危工具，仅保留会话所需能力。
- **产品层强制隔离**：`/sessions` 全部接口的 `owner_id` 取自 JWT `sub`，所有查询都带 owner 条件；
  他人会话返回 404（连存在性都不泄露），事件日志同样按会话归属过滤。见 `docs/api.md`。
- **Harness 层按用户隔离的边界是进程**：上游 `SessionPersistence.list()` 没有调用方身份、
  workspace 域是进程全局、浏览器请求共用 owner peer，单个共享 Host 无法按用户隔离（要改上游全链路，
  与 ADR-0001 冲突）。因此每个登录用户获得一个独立的 `dsh web` 进程：
  - 独立 `DSH_HOME`（`<repo>/.dsh/users/<userId>`，workspace / 会话文件 / projection cache 各自一份）；
  - MySQL 后端通过 `COLAX_USER_SCOPE=<userId>` 给 `dsh_sessions.user_id` 打标，`list/stat/open/create`
    全部带用户条件，其他用户的行一律视为不存在；未配置 scope 的 Host（登录门）不提供任何会话；
  - `@colax/hola-host` 通过 `/api/colax/identity` 暴露本 Host 所属用户，浏览器据此把会话路由到账号自己的 Host。
- **密钥体检**：`@colax/hola-host` 的 `/api/colax/health` 会解析本 Host 实际会用到的 provider 凭据
  （`DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`），按前缀判断它是否属于别的服务商
  （例如把 OpenRouter 的 `sk-or-v1-` 填进 DeepSeek 官方槽）。命中时返回中文说明（只保留 `sk-or-v1-…`
  这样的族前缀，不泄露密钥），浏览器顶部弹出「模型密钥可能无法通过校验」。这直接对应「本轮运行失败：
  API 密钥无效」这类 401：供应商只会回一句带末四位的英文报错，体检把原因和改法提前说清楚。
- 会话默认模型路由由 `COLAX_DEFAULT_PROVIDER` / `COLAX_DEFAULT_MODEL` 决定，默认使用真实
  DeepSeek 网关（`deepseek-official` / `deepseek-flash`），密钥走 `DEEPSEEK_API_KEY`。
- 服务商密钥服务端加密存储，客户端永不获取明文。
- 本地开发的 Host 启动器由 Server 进程按需拉起（`POST /hosts/ensure`）；生产部署把这一层替换成
  **每用户容器/沙箱编排**，协议不变。v0.1+ 再补资源配额与回收策略。

## Harness 插件与会话持久化（M2 结论）

M2 用三个独立包验证了"不改上游、外挂扩展"这条路可行：

| 包                                                    | 作用                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `apps/hola/harness-plugins/hola-brand`                | client 插件样例：占用 `sidebar.brand.name` 槽渲染 "Hola" 品牌                         |
| `apps/hola/harness-plugins/hola-account`              | client 插件：未登录全屏拦截 + 侧栏登录 / 注册 / 退出，并把浏览器路由到账号自己的 Host |
| `apps/hola/harness-plugins/hola-host`                 | Host 插件：通过 `/api/colax/identity` 暴露本 Host 所属的产品用户，并体检模型密钥      |
| `apps/hola/harness-plugins/session-persistence-mysql` | Host 插件：把会话日志写入 MySQL，替代官方 JSONL 后端，并按 `userScope` 隔离           |

`hola-account` 以 `priority: -1` 覆盖上游 `settings.launcher` 单槽（即侧边栏底部原来显示"更多 / 登录"的账号入口）。
菜单包含「设置」和账号动作：未登录为「邮箱登录」「注册账号」（点开独立弹窗），登录后为「退出登录」；
触发按钮登录前显示"更多"，登录后直接显示邮箱名。
未登录时插件用 portal 挂载全屏 gate（z-index 10000）拦截整个产品界面，登录或注册成功后才放行；
token 在挂载时通过 `GET /me` 校验，失效则清空并重新拦截。
它调用 Server 的 `POST /auth/login`、`/auth/register`、`/auth/logout`、`POST /hosts/ensure`。
登录态只存 `127.0.0.1` 上的 Cookie（不区分端口，登录门与各用户 Host 共享同一份），
`localStorage` 按 origin 隔离，不能再参与读取：曾同时读两者，导致「登录门认为已登录、用户 Host 认为未登录」，
两边互相 `location.replace` 成死循环。现在 `localStorage` 只在没有 Cookie 时被清理。
登录后 gate 读取 `/api/colax/identity`，若当前 Host 不属于该账号就跳转到该账号自己的 Host。
**用户 Host 上永远不会出现登录表单**：该 Host 只服务一个账号，在这里登录会把下一个账号的会话写进前一个账号的
作用域，因此"未登录 / token 失效 / 退出登录"三种情况都直接送回登录门（`hostIdentity.portalUrl`）。
自动跳转会写一枚 `colax.route.v1` Cookie 记录「从哪跳到哪」；如果下一次跳转正好是它的反向（15 秒内），
或目标就是当前页面，就拒绝执行并显示「重试 / 回登录页」，用熔断而不是继续无限跳转。
身份接口读不到时同样不自动跳转：用户 Host 读不到身份与登录门的身份都是 `null`，盲目跳转正是循环的来源。
挂载时还会读取 `/api/colax/health`，把密钥体检结果渲染成顶部横幅（`data-hola-account="model-warning"`）。
本地联调 Server 的 CORS 在非 production 下放行任意 `127.0.0.1:<port>` 源（各用户 Host 使用随机端口）；生产态收紧到显式 allow-list。
生产态应换成 httpOnly Cookie / 安全存储，不要沿用开发态 Cookie。上游原来的「登录」是模型服务商授权，与产品邮箱账号无关。

结论与约束：

1. **client 插件挂载可行。** 上游`web-app`运行时会加载 profile 中注册的插件；包外构建只需产出
   `window.__ModuleLoader__.load({ id, factory })` 形式。已用自研 `esbuild` 包装脚本（`hola-brand/scripts/build.mjs`）验证。
2. **槽冲突需要显式优先级。** 上游/壳层已注册 `sidebar.brand.name`，等价覆盖必须 `priority: -1`。
3. **持久化后端替换可行。** `SessionPersistence` 是抽象服务类，后端只负责 header 存储 + 追加式事件日志；
   MySQL 实现沿用 `dsh-session-persistence` 导出的 `materializeCreateHeader` / `materializeAppendBatch` /
   `assertContiguous` / `validateStoredEvents`，与原 JSONL 后端行为一致（seq 从 0、读失败闭合、单写句柄）。
4. **后端必须自己接管实时事件路由。** 会话事件不会自动落库：后端要监听 `session/event`、`session/flush`、
   `session/disposed`，把事件投递到已打开的写句柄。少了这三个监听，只有 `create` 时的种子事件会写进去。
5. **验证结果。** 一轮真实模型会话产生 20 条事件（`turn/start` … `turn/end`、会话标题），重启进程后
   会话仍在侧边栏并可继续追加（20 → 30 条，seq 连续，递增 `revision`）。
6. **验证办法。** 使用真实 DeepSeek 网关（`DEEPSEEK_API_KEY`）完成完整会话链路；不再提供本地模型桩。
7. **写入按 checkpoint 聚合。** 实时事件先缓冲，在 `sessions.flush`（每次模型请求、工具派发、step 之前）
   一次性提交，一轮 10 条事件只产生 3–4 次事务，而不是 10 次；提交失败会把整批退回缓冲，下次
   checkpoint 重试，不丢事件。
8. **写租约落在数据库里。** `open(id, 'write')` 用一条原子 `UPDATE` 抢占 `owner_id` / `owner_locked_at`；
   每次提交（以及无事件 checkpoint）刷新心跳。进程崩溃后租约在 `leaseSeconds`（默认 60s）到期可被接管，
   被接管方的下一次提交返回 `SessionOwnershipLostError`，不会与新写入者交错；正常关闭会清空租约，
   重启立即可写。

表归属：`dsh_sessions` / `dsh_session_events` 由 Host 插件在挂载时创建，属于 harness 的日志层；
`hola_sessions` 仍是产品层元数据（owner、标题、模型、状态）。M3 需确定两层的映射关系（同 id 关联，还是产品层独立主键）。

尚未做（M3 硬化项）：

- 读路径无缓存：`list()` 每次调用都校验全部 header，会话量大时需要分页或物化投影。
- 崩溃时最后一段未提交事件会丢失（与官方 JSONL 的窗口相同）；如需更小的丢失窗口可缩短 checkpoint 间隔。
- 租约到期前的重启会立刻报 `SessionAlreadyOwnedError`，后续可加短暂等待重试。
- 上游 `dsh-session-persistence-sqlite` 用于桌面端，云端与桌面端事件格式需保持同一 catalog 版本。
  Web / 桌面共享前端在 `apps/hola/src/widgets/constants/catalog.ts` 暴露 `EVENT_CATALOG_VERSION`（当前 v1）；
  协议变更时同步 bump 并更新本节与桌面持久化后端。

## 环境与端口

| 项       | 本地                                    |
| -------- | --------------------------------------- |
| Server   | `http://localhost:3000`                 |
| MySQL    | `127.0.0.1:3306`（docker compose）      |
| Redis    | `127.0.0.1:6379`（docker compose）      |
| Hola Web | 规划 `https://local.hola.colajs.com`    |
| Manager  | 规划 `https://local.manager.colajs.com` |

## 相关文档

- PRD：[`docs/prd/v0.0.1_项目初始化.md`](prd/v0.0.1_项目初始化.md)
- ADR：[`docs/adr/0001-harness-integration.md`](adr/0001-harness-integration.md)

## v0.62.0 桌面双存储与官网

- 存储驱动：Server 通过 `STORAGE_DRIVER=mysql|sqlite` 选择驱动。MySQL 与 SQLite schema 字段和值类型保持一致
  （SQLite 时间戳为 epoch 毫秒，`updated_at` 由触发器维护），`seed.ts`/`migrate.ts`/健康探针/原始 SQL 均有驱动分支。
- 数据隔离：云版本会话只写云端 MySQL；本地版本会话只写本机 SQLite，两者不自动迁移或同步。
- 统一认证：前端 `/auth/*` 始终访问 `platform.cloudApiBase`；本地 Server 拒绝本地 `/auth/*`（`CLOUD_AUTH_ONLY`），
  认证中间件向云端 `/me` 校验 token 并把云端账号映射为本地 `core_users` 行（无密码）供 `owner_id` 外键与隔离使用。
- 本地 Harness：`@colax/session-persistence-sqlite` 在 SQLite 中自建 `dsh_sessions` / `dsh_session_events`；
  `apps/hola/desktop-runtime/profiles/{web,sdk}` 按 `STORAGE_DRIVER` 选择 MySQL 或 SQLite 插件。
- 桌面运行时：Rust `local_runtime.rs` 启动随包 Node + Server sidecar，使用随机回环端口、应用数据目录 SQLite、
  工作区与 `DSH_HOME_ROOT`，退出时清理；`prepare-desktop-runtime.mjs` 生成 `src-tauri/resources/runtime`。
- 官网：`apps/website` 为独立 Vite + React 19 + CSS Modules + 设计令牌静态站点，端口 5176，不依赖登录态与数据库。
  需求与验收见 `docs/prd/v0.62.0_Hola桌面双存储与官网.md`。
