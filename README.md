# Colax

CodeX 项目：打造综合 AI 场景，将虚拟 AI 与真实物理世界交叉融合。

## 组成

| 端     | 名称                   | 技术栈                                                 | 域名                 |
| ------ | ---------------------- | ------------------------------------------------------ | -------------------- |
| 产品端 | **Hola**（Web / 桌面） | React + Vite + DeepSeek Harness；桌面为 Tauri 2 + Rust | `hola.colajs.com`    |
| 管理端 | **Manager**            | React + Vite                                           | `manager.colajs.com` |
| 服务端 | **Server**（API）      | Fastify + Drizzle + MySQL 8 / SQLite + Redis 7         | 内部服务             |
| 官网   | **website**            | React + Vite（静态站点）                               | `hola.colajs.com`    |

## 目录结构

```
apps/
  hola/            # 产品端（Web / 桌面共享 React 19 + Vite 8 前端，Tauri 2 桌面壳）
  │  src/          # 登录、会话工作台、资产与插件中心、widgets、common、插件注册表
  │  harness-plugins/ # DeepSeek Harness 自研插件（client + Host，含 MySQL/SQLite 持久化、流式桥、WebCli）
  │  desktop-runtime/ # 桌面 profile 模板（web / sdk，按 STORAGE_DRIVER 选择持久化后端）
  │  src-tauri/    # Tauri 2 壳、本地 sidecar 与 WebCli Rust 实现、平台打包配置与图标
  │  scripts/, worker/, test/ # 桌面运行时准备、Cloudflare Worker、单测与 Playwright UI
  manager/         # Alpha Admin 管理端（React 19 + Vite 8 + Ant Design v6）
  server/          # 后端 API（Fastify + Drizzle + MySQL / SQLite / D1 + Redis，Worker 复用业务路由）
  website/         # Hola 产品官网（React + Vite 静态站点，Cloudflare Worker colax-website）
packages/
  config/          # 共享 tsconfig / prettier
  contracts/       # 共享协议与类型（zod）
  desktop-runtime/ # 桌面本地运行时依赖聚合（Harness + Hola 插件）
  chrome-plugin/
    webcli/        # WebCli_PRO：Chrome MV3 扩展 + 本地 daemon + wpro CLI/适配器
scripts/           # 构建脚手架（如 TS 产物导入别名改写）
infra/             # docker-compose（MySQL / Redis / nginx）与 Hola 域名反代配置
deploy/            # Cloudflare 部署与 GitHub Releases 发布说明
docs/              # 文档地图、PRD、ADR、架构与数据库规范
.github/           # CI 与桌面端 Release 工作流
```

## 环境要求

- Node.js >= 24.9.0（生产按 PRD 使用 26）
- pnpm 12
- Docker（本地 MySQL 8 + Redis 7）
- Rust stable（仅桌面端，Tauri 2 需要 >= 1.77.2）

## 快速开始

```sh
pnpm install
cp .env.example .env
pnpm infra:up          # 启动 MySQL 8 + Redis 7 + nginx（local.hola.colajs.com）
pnpm --filter @colax/server db:seed   # 迁移 + 种子（角色/权限/管理员）
pnpm dev               # 启动后端 API（http://localhost:3000/healthz）
pnpm --filter @colax/manager dev   # 管理端 Web（http://127.0.0.1:5174/）
pnpm --filter @colax/hola dev      # Hola Web（http://127.0.0.1:5175/）
pnpm --filter @colax/website dev   # Hola 官网（http://127.0.0.1:5176/）
pnpm typecheck
pnpm test
```

默认管理员：`admin@colajs.com` / `colax-admin-dev`（见 `.env` 的 `SEED_MANAGER_*`，仅用于本地）。

管理端使用 React 18 + Vite 8 + Ant Design 6。侧边栏底部的账户入口打开「设置」，可分别调整
外观（浅色 / 深色 / 跟随系统）、字体大小（小 / 标准 / 大）、布局密度（紧凑 / 标准 / 宽松）
与强调色，并在同一面板退出登录；设置保存在浏览器 `colax.manager.theme.v2`（自动迁移 v1）。主题实现见
`apps/manager/src/widgets/themes/config.ts`（目录规范见 §3.3）。如需在 IDE 里查询 antd 组件文档，全局 OpenCode 配置已注册官方 MCP
（`npx -y @ant-design/cli mcp`）。

### 本地跑通 Harness（每用户独立 Host）

Harness spike 的 profile 在 `.dsh/profiles/web/`，默认路由走真实 DeepSeek 网关，
启动前请提供 `DEEPSEEK_API_KEY`：

```sh
DEEPSEEK_API_KEY=sk-... \
DSH_HOME=$PWD/.dsh DATABASE_URL='mysql://colax:colax@127.0.0.1:3306/colax' \
  pnpm dsh --profile web --no-open --host 127.0.0.1 --port 4517   # 登录门
```

登录后浏览器会被路由到该账号自己的 Host；**密钥填错服务商**（例如把 OpenRouter 的 `sk-or-v1-…` 填进
DeepSeek 官方槽）会在页面顶部给出中文提示，而不是等一轮请求失败后只看到 `401`。

### 桌面云版本 / 本地版本

- 桌面端首次启动选择「云版本」或「本地版本」，配置保存在 `colax.hola.runtime.v1`；可在「设置 → 关于」切换。
- 云版本会话写入云端 MySQL；本地版本通过随包 Node + Server sidecar 写入应用数据目录 `local-data/hola.sqlite`。
- 注册、登录、刷新与退出始终走云端认证接口；本地版本不提供本地注册/登录。
- 两种模式数据相互独立，不自动迁移或同步；Web 端固定为云版本。
- 桌面端登录页右上角提供「服务器设置」，点击后登录卡片翻转到背面配置并立即保存 Server 地址；在线版桌面端可在此修改默认云端地址。登录/注册切换与报错提示使用高度过渡动画。
- 桌面构建：`pnpm --filter @colax/hola build:desktop` 产出统一桌面版（含本地运行时）；
  `pnpm --filter @colax/hola build:desktop:online` 产出轻量在线版桌面端（`Hola Online`，默认连接云端 `https://hola.colajs.com`，仅云端模式）。
- 本地开发验证 SQLite Server：`STORAGE_DRIVER=sqlite SQLITE_PATH="$PWD/.dsh/hola.sqlite" CLOUD_API_BASE=http://127.0.0.1:3000 pnpm dev`。

API 说明见 [docs/api.md](docs/api.md)。

## 里程碑

| 阶段 | 内容                                                     | 状态   |
| ---- | -------------------------------------------------------- | ------ |
| M0   | 仓库地基、workspace、本地基础设施、CI                    | ✅     |
| M1   | 认证闭环（邮箱 + 密码、JWT、RBAC 表结构）                | ✅     |
| M2   | DeepSeek Harness 集成 spike（客户端插件 + MySQL 会话）   | ✅     |
| M3   | Hola Web MVP（会话、搜索、工作台、服务商设置、个人中心） | 待开始 |
| M4   | 管理端 MVP（用户管理、权限管理）                         | 待开始 |
| M5   | 桌面端（Tauri + SQLite 本地会话 + 云/本地双模式）        | ✅     |
| M6   | Hola 官网 `apps/website` 与桌面本地运行时打包            | ✅     |
| M6   | 三环境部署与开源交付                                     | 待开始 |

详见 [docs/prd/v0.0.1_项目初始化.md](docs/prd/v0.0.1_项目初始化.md) 与 [docs/architecture.md](docs/architecture.md)。

## 许可

[MIT](LICENSE)
