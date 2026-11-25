# Hola nginx 资源定义

本目录只放 nginx **资源定义**（配置与说明），属于 `infra/`，不是 workspace 包，也不含证书私钥。

## 域名

| 环境 | 域名                           | 入口                                   |
| ---- | ------------------------------ | -------------------------------------- |
| 生产 | `https://hola.colajs.com`      | nginx → 登录门 / Server                |
| 测试 | `https://test.hola.colajs.com` | 同上                                   |
| 本地 | `http://local.hola.colajs.com` | nginx → 本机 `127.0.0.1:4517` / `3000` |

## 路由

| 路径           | 转发到                       | 说明                                                  |
| -------------- | ---------------------------- | ----------------------------------------------------- |
| `/colax-api/*` | `127.0.0.1:3000`（去掉前缀） | 产品端 API：`/auth/*`、`/sessions/*`、`/hosts/ensure` |
| `/healthz`     | `127.0.0.1:3000`             | Server 健康检查                                       |
| `/`            | `127.0.0.1:4517`             | DSH 登录门（Hola 登录/注册表单由插件注入）            |

## 本地使用

1. 本机 hosts 增加（需要管理员权限，**本仓库不代为修改**）：

   ```
   127.0.0.1  local.hola.colajs.com
   ```

2. 先按根 README 启动 MySQL、Server、登录门（4517）。
3. 用 Docker 启动 nginx（推荐，无需本机安装）：

   ```sh
   pnpm infra:nginx:up
   pnpm infra:nginx:logs
   ```

   容器 `colax-nginx` 只挂载 `docker/hola-local.conf`，上游为宿主机
   `host.docker.internal:3000` / `:4517`；生产配置不会在本地加载（缺证书）。
   宿主机端口默认 `80`，可用 `NGINX_HTTP_PORT` 覆盖。

4. 原生 nginx（可选，未安装时可跳过）：

   ```sh
   nginx -p infra/nginx -c nginx.conf -t
   nginx -p infra/nginx -c nginx.conf
   ```

   此时使用 `conf.d/hola-local.conf`（上游 `127.0.0.1`）。

5. 浏览器访问 `http://local.hola.colajs.com/`，首次需带登录门 token（见根 README）。

   若 `curl` 正常但浏览器报连不上，通常是系统代理没放行该域名（macOS 可用 `scutil --proxy`
   查看）。把 `local.hola.colajs.com` 加入「代理绕过 / ExceptionsList」后重试。

> 不要把生产域名 `hola.colajs.com` 当本地入口：生产配置监听 443 且需要证书，本地容器只加载 local 配置。

## 生产使用

- DNS 将 `hola.colajs.com` / `test.hola.colajs.com` 指向 nginx 所在主机。
- 证书放到 `/etc/nginx/certs/`（`*.fullchain.pem` + `*.key`），文件名与 `conf.d/hola-prod.conf` 一致。**禁止提交证书与私钥**。
- Server 侧设置 `TRUST_PROXY=true`，并确认 `CORS_ORIGINS` 含 `https://hola.colajs.com`、`https://local.hola.colajs.com`（默认值已包含）。
- 管理端仍走 `manager.colajs.com`，与 Hola 域名分离。

## 尚未实现（⏳）

登录后用户会被跳转到各自的 Harness Host 随机端口（`127.0.0.1:<port>`）。当前配置只代理**公用入口**，
还没做「按登录用户粘滞转发到该用户 Host 端口」的动态路由。生产上线前需要补这层（例如 `auth_request`
向 Server 查询 `userScope → port`，再 `proxy_pass` 到变量 upstream），并确保同一用户的请求始终落到
同一个 Host 进程。
