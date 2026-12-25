# deploy/ — 生产发布编排

本目录只用于**生产环境发布**，与本地基础设施 `infra/` 严格区分。

## 当前方案

- [Cloudflare 部署（colamuse.com）](./cloudflare.md)：`apps/website` → `colamuse.com` / `www.colamuse.com`；
  `apps/hola` 前端 → `hola.colamuse.com`；`apps/manager` → `manager.colamuse.com`；`apps/server` API →
  `api.colamuse.com` + D1 `colax-cloud`（`STORAGE_DRIVER=d1`，含 MySQL 业务数据迁移与边缘对话运行时）。
- [GitHub 桌面端发布](./github-releases.md)：GitHub Actions 构建 macOS / Windows / Linux 的 Hola 桌面端统一版与
  在线版安装包，发布到 GitHub Releases；官网下载入口指向 `/releases/latest`。

## 放什么

- 镜像构建与推送参数、发布流水线入口
- Kubernetes / Helm / 其他编排清单
- 灰度、回滚、环境变量模板（不含真实密钥）
- 发布前的检查清单

## 不放什么

| 内容                              | 正确位置                       |
| --------------------------------- | ------------------------------ |
| 本地/测试依赖服务（MySQL、Redis） | `infra/docker-compose.yml`     |
| MySQL / Redis / Nginx 的资源配置  | `infra/{mysql,redis,nginx}`    |
| 业务代码、数据库迁移              | `apps/`、`apps/server/drizzle` |
| 真实密钥、证书私钥                | 部署平台的 Secret 管理         |

本地依赖用 `pnpm infra:up` 启动；规范见 `docs/prd/v0.0.2_标准化规范.md` §5。
