# apps/hola — Hola 产品端

Hola 是一个产品，Web 与桌面共享同一份 UI，只产出两种构建目标（见 `docs/prd/v0.0.2_标准化规范.md` §3.4）。

## 当前内容

- `harness-plugins/` — DeepSeek Harness 自研插件（client 与 Host 两侧），作为 workspace 子包独立构建与测试。
  - `hola-brand`：侧边栏品牌（含隐藏 logo 的空占用者）
  - `hola-account`：登录门 / 登录注册 / 退出 / Host 路由
  - `hola-host`：`/api/colax/identity` 与凭据体检
  - `session-persistence-mysql`：MySQL 会话日志与 `userScope` 隔离
- `src/` — Web / 桌面共享的 React 前端（Vite `root: 'src'`），按 §3.3 分层：
  - `common/`：公共样式
  - `pages/Login`、`pages/Sessions`：登录/注册与会话列表（真实 API）
  - `widgets/apis/client.ts`：唯一后端入口，含 token 刷新与 `colax.auth.v1` Cookie 同步
  - `widgets/{components,libs,constants,themes}`：品牌、错误描述、事件目录版本、主题
  - `platform/`：接口 + `web` / `desktop` 两套实现，页面里不做 `isTauri` 判断
- `src-tauri/` — Tauri 2 桌面壳**骨架**：`Cargo.toml`、`tauri.conf.json`、`capabilities/`、Rust `main`、
  `icons/` 与 `resources/` 占位。`bundle.active=false`，尚无图标，**未打包验证**。

## 命令（在仓库根执行）

```sh
pnpm --filter @colax/hola dev           # Web 开发服务器 http://127.0.0.1:5175/
pnpm --filter @colax/hola build         # Web 构建 → apps/hola/dist（根 pnpm build 只触发这个）
pnpm --filter @colax/hola typecheck     # tsc --noEmit
pnpm --filter @colax/hola dev:desktop   # Tauri dev（本机 Rust stable 1.100.0 已就绪）
pnpm --filter @colax/hola build:desktop # Tauri 打包（仍需补图标 + 开启 bundle.active）
```

根 `pnpm -r build` 只会触发 Web 构建；桌面打包走独立命令。环境变量只暴露 `VITE_` 前缀：
`VITE_API_BASE` 覆盖 Server 地址，`VITE_PLATFORM=desktop` 与 `VITE_DESKTOP_API_BASE` 用于桌面目标。

## 页面与 API

| 页面         | 调用的 Server 路由                                                             |
| ------------ | ------------------------------------------------------------------------------ |
| 登录 / 注册  | `POST /auth/login`、`POST /auth/register`，401 时自动 `POST /auth/refresh`     |
| 账户         | `GET /me`，退出 `POST /auth/logout`                                            |
| 会话         | `GET/POST /sessions`、`PATCH/DELETE /sessions/:id`、`GET /sessions/:id/events` |
| 打开 Harness | `POST /hosts/ensure`，返回 URL 交给平台适配层跳转                              |

前端登录态 Cookie（`colax.auth.v1`）在登录/注册后有效 **1 天**（`AUTH_COOKIE_MAX_AGE_SECONDS`）；
服务端 access token 仍为 15 分钟、refresh token 仍为 7 天，到期由前端自动刷新。

Harness 内部的 `dsh_sessions` 与产品层 `hola_sessions` 目前没有映射（M3 待定）。

## 桌面落地前置条件

1. Rust 工具链已就绪：stable 1.100.0（要求 >= 1.77.2）。
2. 在 `src-tauri/icons/` 放入真实图标并把 `bundle.active` 改为 `true`。
3. 把 `dsh` sidecar 与桌面默认配置放进 `src-tauri/resources/`，并在
   `src/platform/desktop/` 补齐平台能力；不要把桌面运行时代码放进 Web 产物。

## GitHub

- [DeepSeek Harness Client](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/client)
