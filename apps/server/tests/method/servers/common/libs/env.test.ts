/**
 * @name env.test.ts
 * @description 自动化测试：Hola domain configuration
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// 测试搬迁后目录深度会变化，向上查找 workspace 根而非写死层级。
function findRepoRoot(): string {
  let directory = dirname(fileURLToPath(import.meta.url))
  for (;;) {
    if (existsSync(join(directory, 'pnpm-workspace.yaml'))) {
      return directory
    }
    const parent = dirname(directory)
    if (parent === directory) {
      throw new Error('pnpm workspace root not found')
    }
    directory = parent
  }
}

const repoRoot = findRepoRoot()
const read = (path: string): string => readFileSync(resolve(repoRoot, path), 'utf8')

describe('Hola domain configuration', () => {
  it('allows the new product domains in the Server CORS default', () => {
    const envSource = read('apps/server/src/servers/common/libs/env.ts')
    for (const origin of ['https://hola.colajs.com', 'https://local.hola.colajs.com']) {
      expect(envSource, `CORS 默认应包含 ${origin}`).toContain(origin)
    }
    expect(envSource).not.toContain('https://x.colajs.com')
  })

  it('proxies the product domains and the same-origin API in nginx', () => {
    const prod = read('infra/nginx/conf.d/hola-prod.conf')
    const local = read('infra/nginx/conf.d/hola-local.conf')
    expect(prod, 'nginx 应服务 hola.colajs.com').toContain('server_name hola.colajs.com')
    expect(prod, 'nginx 应服务测试域名').toContain('server_name test.hola.colajs.com')
    expect(local, 'nginx 应服务本地域名').toContain('server_name local.hola.colajs.com')

    const routes = read('infra/nginx/snippets/hola-locations.conf')
    expect(routes).toContain('/colax-api/')
    expect(routes, '同源 API 需剥掉前缀').toContain('rewrite ^/colax-api/(.*)$ /$1 break;')
  })

  it('routes one shared origin to the per-user Host through auth_request', () => {
    const routing = read('infra/nginx/snippets/hola-routing.conf')
    expect(routing, '应按 cookie 查询用户 Host').toContain('/hosts/route')
    expect(routing).toContain('auth_request /_colax_route;')
    expect(routing, '端口来自 Server 响应头').toContain(
      'auth_request_set $colax_host_port $upstream_http_x_colax_host_port;',
    )
    expect(routing, '未登录应回到专用登录域').toContain('error_page 401 403 = @colax_login;')
    expect(routing, '登录域要带回跳地址').toContain('next=$scheme://$http_host/')
    expect(routing, 'Host 需要 WebSocket 升级').toContain('proxy_set_header Upgrade $http_upgrade;')

    const docker = read('infra/nginx/docker/hola-local.conf')
    expect(docker, '容器内经网关访问宿主机').toContain('host.docker.internal')
    expect(docker, '变量 host 需要运行时解析').toContain('resolver 127.0.0.11')
  })

  it('splits the sign-in gate onto its own authority', () => {
    const local = read('infra/nginx/conf.d/hola-local.conf')
    const prod = read('infra/nginx/conf.d/hola-prod.conf')
    const docker = read('infra/nginx/docker/hola-local.conf')
    const login = read('infra/nginx/snippets/hola-login-locations.conf')

    for (const [name, config, loginHost] of [
      ['本地', local, 'login.local.hola.colajs.com'],
      ['容器', docker, 'login.local.hola.colajs.com'],
      ['生产', prod, 'login.hola.colajs.com'],
    ] as const) {
      expect(config, `${name} nginx 应服务专用登录域`).toContain(`server_name ${loginHost}`)
      expect(config, `${name} nginx 应把匿名请求送到登录域`).toContain(`$colax_login_origin`)
    }

    // The gate and the Hosts use the same cookie name, so they must not share
    // an origin: the sign-in authority only proxies the gate plus the API.
    expect(login).toContain('/colax-api/')
    expect(login, '登录域只代理登录门').toContain(
      'proxy_pass http://$colax_upstream_host:$colax_portal_port;',
    )
    expect(login).not.toContain('auth_request')
  })

  it('keeps .env.example aligned with the Server defaults', () => {
    const example = read('.env.example')
    expect(example).toContain('https://hola.colajs.com')
    expect(example, '不应残留旧产品域名').not.toContain('x.colajs.com')
  })
})
