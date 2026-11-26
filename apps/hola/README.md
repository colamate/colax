# apps/hola — Hola 产品端

Hola 是一个产品，Web 与桌面共享同一份 UI，只产出两种构建目标（见 `docs/prd/v0.0.2_标准化规范.md` §3.4）。

## 当前内容

- `harness-plugins/` — DeepSeek Harness 自研插件（client 与 Host 两侧），作为 workspace 子包独立构建与测试。
  - `hola-brand`：侧边栏品牌
  - `hola-account`：登录门 / 登录注册 / 退出 / Host 路由
  - `hola-host`：`/api/colax/identity` 与凭据体检
  - `session-persistence-mysql`：MySQL 会话日志与 `userScope` 隔离

## 规划中（⏳）

- `src/` — Web / 桌面共享的 React 前端，按 §3.3 的 `common/` + `pages/<Page>/` + `widgets/` 布局；
- `src-tauri/` — Tauri 2 桌面壳；
- 构建脚本：`dev` / `build` 为 Web，`dev:desktop` / `build:desktop` 为桌面。

目录尚未创建前，禁止在代码或脚本中引用 `apps/hola/src` 下的路径。插件仍由根 `pnpm` 命令按包名调用
（如 `pnpm --filter @colax/hola-account test`）。
