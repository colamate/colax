# Hola nginx 资源定义

本目录只放 nginx **资源定义**（配置与说明），属于 `infra/`，不是 workspace 包，也不含证书私钥。

## 域名

| 环境 | 域名                           | 入口                                   |
| ---- | ------------------------------ | -------------------------------------- |
| 生产 | `https://hola.colajs.com`      | nginx → 登录门 / Server                |
| 测试 | `https://test.hola.colajs.com` | 同上                                   |
| 本地 | `http://local.hola.colajs.com` | nginx → 本机 `127.0.0.1:4517` / `3000` |

## 路由

所有用户共用一个对外 `host:port`。除 API 与健康检查外，每个请求先由 Server 判定归属，再反代到该用户自己的 Host：

| 路径            | 转发到                       | 说明                                                                     |
| --------------- | ---------------------------- | ------------------------------------------------------------------------ |
| `/colax-api/*`  | `127.0.0.1:3000`（去掉前缀） | 产品端 API：`/auth/*`、`/sessions/*`、`/hosts/ensure`                    |
| `/healthz`      | `127.0.0.1:3000`             | Server 健康检查                                                          |
| `/_colax_route` | `127.0.0.1:3000/hosts/route` | 内部 `auth_request`：读 `colax.auth.v1` Cookie，返回 `x-colax-host-port` |
| `/`（已登录）   | `127.0.0.1:<用户 Host 端口>` | 该账号自己的 Harness Host，含 WebSocket                                  |
| `/`（未登录）   | `127.0.0.1:4517`             | DSH 登录门（`error_page 401 403 = @colax_gate`）                         |

请求流程图：

```
browser ──> nginx:80/443
             ├─ /colax-api/*  ──────────────> Server:3000
             └─ /  ── auth_request ──> Server /hosts/route
                        │ 204 + x-colax-host-port
                        └──> 127.0.0.1:<port>（该用户 Host；401/403 回登录门）
```

### Cookie 与 Host 令牌

- `colax.auth.v1`（产品登录态）由插件写在**当前域名**下，nginx 用它判定用户，浏览器不再跳到
  `127.0.0.1:<随机端口>`，因此 Cookie 不会跨主机名丢失。
- 每个 `dsh web` 进程会自己签发 `dsh-auth-<hash>` Cookie；共享登录门签发的那个**不能**用于用户 Host。
  所以首次进入某个 Host 时，客户端会用 `/hosts/ensure` 返回 URL 里的 `?token=` 在同域名下做一次
  bootstrap，成功后 Cookie 才生效。
- Host 启动时必须带 `--trusted-host <域名>`（Server 用 `COLAX_DSH_TRUSTED_HOSTS` 透传），否则
  `/api` 的 browser-trust fence 会返回 403。
- **不要把 `DSH_*` 变量写进仓库根 `.env`**：dsh 自己也会读这个文件，并拒绝由 `.env` 提供的
  `DSH_*`（必须由启动进程的环境变量提供）。本项目的 Server 侧变量因此用 `COLAX_DSH_*`。

## 本地使用

1. 本机 hosts 增加（需要管理员权限，**本仓库不代为修改**）：

   ```
   127.0.0.1  local.hola.colajs.com
   127.0.0.1  login.local.hola.colajs.com
   ```

   两个域名都必须有：`local.hola.colajs.com` 是产品域，`login.local.hola.colajs.com`
   是独立的登录门域（nginx `server_name` 已配置），缺后者浏览器会报 DNS 解析失败。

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

5. 启动登录门时要带上可信域名（dsh 的 `DSH_*` 只能来自进程环境，不能写进 `.env`）：

   ```sh
   COLAX_DSH_TRUSTED_HOSTS=local.hola.colajs.com \
   DSH_HOME=$PWD/.dsh DATABASE_URL='mysql://colax:colax@127.0.0.1:3306/colax' \
     pnpm dsh --profile web --no-open --host 127.0.0.1 --port 4517 \
       --trusted-host local.hola.colajs.com
   ```

   用户 Host 由 Server 启动，`COLAX_DSH_TRUSTED_HOSTS`（默认读 `.env`）会自动变成 `--trusted-host`。

6. 浏览器访问 `http://local.hola.colajs.com/?token=<登录门 token>`（首次必须带 token）。

   若 `curl` 正常但浏览器报连不上，通常是系统代理没放行该域名（macOS 可用 `scutil --proxy`
   查看）。把 `local.hola.colajs.com` 加入「代理绕过 / ExceptionsList」后重试。

> 不要把生产域名 `hola.colajs.com` 当本地入口：生产配置监听 443 且需要证书，本地容器只加载 local 配置。

## 生产使用

- DNS 将 `hola.colajs.com` / `test.hola.colajs.com` 指向 nginx 所在主机。
- 证书放到 `/etc/nginx/certs/`（`*.fullchain.pem` + `*.key`），文件名与 `conf.d/hola-prod.conf` 一致。**禁止提交证书与私钥**。
- Server 侧设置 `TRUST_PROXY=true`，并确认 `CORS_ORIGINS` 含 `https://hola.colajs.com`、`https://local.hola.colajs.com`（默认值已包含）。
- `COLAX_DSH_TRUSTED_HOSTS=hola.colajs.com,test.hola.colajs.com`，登录门本身也要带 `--trusted-host`。
- 管理端仍走 `manager.colajs.com`，与 Hola 域名分离。

## 已知限制

- **登录门与用户 Host 共用同一个 Cookie 名**：两者都签发 `dsh-auth-<hash>`，且同域名同路径。
  进入某个用户 Host 后，Host 的 Cookie 会覆盖登录门那个，因此「退出登录」后刷新到登录门时会被
  判为无效，只能重新访问带 `?token=` 的地址。计划把登录门拆到独立子域（`login.<域名>`）来彻底
  隔离 Cookie；在那之前这是可通过的临时限制。
- 访问令牌 `ACCESS_TOKEN_TTL_SECONDS` 默认 900 秒。nginx 每个请求都用它判定归属，token 过期后
  浏览器会被送回登录门；需要长时间在线时把 TTL 调大（如 43200），或补上刷新令牌的自动续期。
- 生产环境的登录门本身仍受 dsh `?token=` 保护，首次访问必须带该 token；对公网发布前应先有
  自家登录页或关闭 dsh 自带门禁（需要单独评估，勿直接把 token 固定写进 nginx）。
