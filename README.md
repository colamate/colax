# Colax

CodeX 项目：打造综合 AI 场景，将虚拟 AI 与真实物理世界交叉融合。

## 组成

| 端     | 名称                   | 技术栈                                                 | 域名                 |
| ------ | ---------------------- | ------------------------------------------------------ | -------------------- |
| 产品端 | **Hola**（Web / 桌面） | React + Vite + DeepSeek Harness；桌面为 Tauri 2 + Rust | `hola.colajs.com`    |
| 管理端 | **Manager**            | React + Vite                                           | `manager.colajs.com` |
| 服务端 | **Server**（API）      | Fastify + Drizzle + MySQL 8 + Redis 7                  | 内部服务             |

## 目录结构

```
apps/
  server/          # 后端 API：认证 / 云会话 / 管理端 / 同步
  hola/            # 产品端容器（harness-plugins 已落地；Web + 桌面规划中）
  │  harness-plugins/ # DeepSeek Harness 插件（品牌、登录、Host、会话持久化）
  manager/         # 管理端（React + Vite + antd）
packages/
  config/          # 共享 tsconfig / prettier
  contracts/       # 共享协议与类型（zod，规划中）
infra/             # 基础设施资源：docker-compose（MySQL / Redis）、Hola 域名反代、redis/mysql 配置
deploy/            # 生产发布编排（规划中：镜像、k8s/Helm、灰度回滚）
docs/              # PRD、架构、ADR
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

Harness spike 的 profile 在 `.dsh/profiles/web/`。离线环境用本地 OpenAI 兼容桩
（`node scripts/dev/mock-llm.mjs`），新建会话默认路由即 `colax-mock` / `mock-chat`：

```sh
node scripts/dev/mock-llm.mjs &                     # http://127.0.0.1:4599/v1
DSH_HOME=$PWD/.dsh DATABASE_URL='mysql://colax:colax@127.0.0.1:3306/colax' \
  COLAX_MOCK_API_KEY=mock-key \
  pnpm dsh --profile web --no-open --host 127.0.0.1 --port 4517   # 登录门
```

用真实模型时把默认路由换成官方网关（需要对应 `DEEPSEEK_API_KEY` 等凭据）：

```sh
COLAX_DEFAULT_PROVIDER=deepseek-official COLAX_DEFAULT_MODEL=deepseek-flash ...
```

登录后浏览器会被路由到该账号自己的 Host；**密钥填错服务商**（例如把 OpenRouter 的 `sk-or-v1-…` 填进
DeepSeek 官方槽）会在页面顶部给出中文提示，而不是等一轮请求失败后只看到 `401`。

API 说明见 [docs/api.md](docs/api.md)。

## 里程碑

| 阶段 | 内容                                                     | 状态   |
| ---- | -------------------------------------------------------- | ------ |
| M0   | 仓库地基、workspace、本地基础设施、CI                    | ✅     |
| M1   | 认证闭环（邮箱 + 密码、JWT、RBAC 表结构）                | ✅     |
| M2   | DeepSeek Harness 集成 spike（客户端插件 + MySQL 会话）   | ✅     |
| M3   | Hola Web MVP（会话、搜索、工作台、服务商设置、个人中心） | 待开始 |
| M4   | 管理端 MVP（用户管理、权限管理）                         | 待开始 |
| M5   | 桌面端（Tauri + SQLite 本地会话）                        | 待开始 |
| M6   | 三环境部署与开源交付                                     | 待开始 |

详见 [docs/prd/v0.0.1_项目初始化.md](docs/prd/v0.0.1_项目初始化.md) 与 [docs/architecture.md](docs/architecture.md)。

## 许可

[MIT](LICENSE)
