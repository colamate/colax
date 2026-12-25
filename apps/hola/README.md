# Hola（`apps/hola`）

Hola 是 Colax 的 AI 工作台产品端：一份 React 19 + Vite 8 前端同时服务 **Web** 与 **Tauri 2 桌面**；会话内对话由 Server 按需拉起 DeepSeek Harness（`dsh --profile sdk`），经 SSE 实时推送到前端。桌面统一版支持 **云端 MySQL / 本地 SQLite 双模式** 与随包本地运行时，在线版桌面端只连接云端。

当前版本见 `package.json`（全仓统一版本号）。

## 目录结构

```text
apps/hola/
├── src/                         # Web / 桌面共享前端（Vite root: 'src'）
│   ├── common/                  # 配置（偏好、会话、权限、强调色）、zh/en i18n、设计令牌与全局样式
│   ├── pages/
│   │   ├── login/               # 登录/注册、桌面首次模式选择（DesktopSetup）、服务器设置
│   │   ├── sessions/            # AI 工作台：components/、lib/、module/、plugins/、interface/
│   │   └── assets/              # 技能 / MCP / Agent 与插件中心
│   ├── widgets/
│   │   ├── api/                 # 三层分离：lib/（HTTP、鉴权）、endpoints/（业务）、interface/（类型），api.ts 只聚合
│   │   ├── platform/            # web / desktop 适配、运行时配置、本地 sidecar、WebCli
│   │   ├── plugins/             # 类型化贡献点、注册表与 React hook
│   │   ├── ui/                  # 基于 @base-ui/react 的自研组件（CSS Modules + lucide-react）
│   │   ├── icons/               # 图标注册表
│   │   └── lib/, module/        # 纯函数与品牌/全局加载模块
│   └── index.html, App.tsx, main.tsx
├── harness-plugins/             # DeepSeek Harness 自研插件（7 个 workspace 子包）
├── desktop-runtime/             # 桌面 profile 模板（web / sdk，按 STORAGE_DRIVER 选持久化插件）
├── src-tauri/                   # Tauri 2 桌面壳、Rust 本地运行时/WebCli、平台配置与完整图标
├── scripts/                     # 桌面运行时准备、在线版构建、产物收集、跨平台 pnpm runner
├── worker/, wrangler.jsonc      # Cloudflare Worker：SPA 托管 + /colax-api/* 同源反代
└── test/                        # test/unit/（Vitest）、test/ui/（Playwright）
```

路径别名统一为 `@common/*`、`@pages/*`、`@widget/*`、`@test/*`、`@root/*`（同步于 `tsconfig.json`、`vite.config.ts`、`vitest.config.ts`）。

## Harness 插件

| 子包                                | 侧     | 职责                                                                     |
| ----------------------------------- | ------ | ------------------------------------------------------------------------ |
| `@colax/hola-brand`                 | client | 侧边栏 Hola 品牌占位                                                     |
| `@colax/hola-account`               | client | 登录门、登录/注册、退出与 Host 路由跳转熔断                              |
| `@colax/hola-host`                  | Host   | `/api/colax/identity` 与 `/api/colax/health` 凭据体检                    |
| `@colax/chat-stream-bridge`         | Host   | 将 `agent/assistant-stream` 增量经 stderr 转发给 Server                  |
| `@colax/session-persistence-mysql`  | Host   | MySQL 会话日志（租约、批量提交、`userScope` 隔离）                       |
| `@colax/session-persistence-sqlite` | Host   | 本地 SQLite 会话日志（与 MySQL 契约一致）                                |
| `@colax/hola-webcli`                | Host   | 向对话 Agent 注册 `webcli_status` / `webcli_command` / `webcli_cli` 工具 |

客户端插件的 `lib/client.js` 由 `scripts/build.mjs` 打包为 `window.__ModuleLoader__.load(...)`；修改源码后需重新构建插件产物再重启 `dsh`。详见根 `AGENTS.md`。

## 核心能力

- **认证与存储模式**：登录态以 Cookie `colax.auth.v1` 为事实源（1 天），access token 15 分钟、refresh token 7 天并自动刷新。Web 端固定云端模式；桌面统一版首次启动选择「云版本 / 本地版本」（存 `colax.hola.runtime.v1`，可在「设置 → 关于」切换），两种模式数据相互独立；本地模式注册/登录仍走云端，会话与文件写入应用数据目录 `local-data/hola.sqlite`。
- **会话工作台**：会话搜索/置顶/分叉/导出（Markdown/JSON）、消息编辑重发、项目分组与平铺、快捷键、zh/en i18n、消息反馈与右键菜单、附件上传与鉴权预览、交付物、子代理与后台任务、Plan/Goal、权限预设（只读/工作区可写/完全访问）、斜杠命令与 `@` 文件/会话引用。
- **AI 对话**：Server 直连模型 API 流式写事件，正文/思考逐字增量由 `chat-stream-bridge` 转发；审批与代理提问、上下文压缩提示、「对话 / 轨迹」双视图、模型选择器（会话级 `model`/`reasoningEffort`/`contextWindow`/`maxOutput`）、供应商与模型管理、自动化任务，以及工作区文件/搜索、内嵌浏览器与终端。
- **插件与设置**：`widgets/plugins` 贡献侧栏面板、会话行菜单、设置分区、斜杠命令与消息右键菜单；设置抽屉包含通用、用户中心、外观主题、对话能力、供应商、模型管理、扩展、自动化任务、浏览器扩展（WebCli_PRO）、程序与关于。外观偏好存 `colax.hola.preferences.v1`。
- **WebCli_PRO**：设置 →「浏览器扩展」可安装/启动 Chrome MV3 扩展与本地 daemon（`127.0.0.1:19825`），桌面端经 Tauri 命令复制扩展并打开 `chrome://extensions`；仅本机运行时启用，云端部署返回 `enabled:false`。详见 `packages/chrome-plugin/webcli/README.md`。
- **UI 规范**：CSS Modules + 设计令牌，不使用 Tailwind、antd 或 Radix；交互原语为 `@base-ui/react`，图标为 `lucide-react`，明暗/字号/圆角/密度/强调色由 `data-hola-*` 与 `--c-accent` 驱动。

## 命令（在仓库根执行）

```sh
pnpm --filter @colax/hola dev              # Web 开发服务器 http://127.0.0.1:5175/
pnpm --filter @colax/hola build            # Web 构建 → apps/hola/dist
pnpm --filter @colax/hola typecheck        # tsc --noEmit
pnpm --filter @colax/hola test             # Vitest 单元测试
pnpm --filter @colax/hola test:ui:install  # 首次安装 Playwright Chromium
pnpm --filter @colax/hola test:ui          # Playwright UI 自动化（需先起 3000 + 5175）

pnpm --filter @colax/hola dev:desktop           # Tauri 桌面开发
pnpm --filter @colax/hola build:desktop         # 统一桌面版（云/本地双模式 + 随包本地运行时）
pnpm --filter @colax/hola build:desktop:online  # Hola Online（仅云端，不打包本地运行时）
pnpm --filter @colax/hola collect:desktop-artifacts
pnpm deploy:hola                                # 部署 Cloudflare Worker（colax-hola）
```

构建期常用环境变量：`VITE_API_BASE` 覆盖 Server 地址（本地回环默认直连 `http://127.0.0.1:3000`，部署域名使用同源 `/colax-api`），`VITE_PLATFORM=desktop`、`VITE_DESKTOP_API_BASE`、`VITE_HOLA_EDITION=online`、`VITE_DEPLOY_TYPE=docker`。UI 测试可指定 `HOLA_URL`、`HOLA_API_URL`。Server 侧依赖 `STORAGE_DRIVER`、`SQLITE_PATH`、`CLOUD_API_BASE`、`COLAX_RUNTIME_ROOT`、`DEEPSEEK_API_KEY` 等，见根 `.env.example`。

## 桌面打包与发布

`bundle.active: true`，`src-tauri/icons/` 已包含完整图标。`build:desktop` 通过 `scripts/prepare-desktop-runtime.mjs` 将 Node、Server 生产依赖、Harness 与 Hola 插件、web/sdk profile 模板及 WebCli_PRO 复制到 `src-tauri/resources/runtime`，由 Rust `local_runtime.rs` 以 `COLAX_RUNTIME_ROOT` 启动本地 sidecar；`tauri.{macos,windows,linux}.conf.json` 决定平台安装包格式，在线版配置见 `tauri.online.conf.json`。

`.github/workflows/desktop-release.yml` 自动构建所有平台安装包并上传 GitHub Releases（附 `SHA256SUMS.txt`），流程见 `deploy/github-releases.md`。

## 云端部署

`wrangler.jsonc` + `worker/index.ts` 将 SPA 部署为 Cloudflare Worker `colax-hola`（`hola.colamuse.com`），同 Worker 反代 `/colax-api/*` 到 `API_ORIGIN`（默认 `https://api.colamuse.com`），SPA 路由回退为单页应用。详见 `deploy/cloudflare.md`。

## 相关文档

- 根 `AGENTS.md`（开发流程、目录分层、测试与 UI 规范）、`docs/api.md`、`docs/architecture.md`、`docs/prd/`
- `apps/hola/desktop-runtime/README.md`、`apps/hola/scripts/README.md`、`apps/hola/test/ui/README.md`
- `apps/hola/harness-plugins/session-persistence-{mysql,sqlite}/README.md`、`packages/desktop-runtime/README.md`
- `packages/chrome-plugin/webcli/README.md`、`deploy/cloudflare.md`、`deploy/github-releases.md`
