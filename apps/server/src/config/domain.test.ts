import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const read = (path: string): string => readFileSync(resolve(repoRoot, path), 'utf8')

describe('Hola domain configuration', () => {
  it('allows the new product domains in the Server CORS default', () => {
    const envSource = read('apps/server/src/config/env.ts')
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
    expect(routes).toContain('127.0.0.1:4517')
  })

  it('keeps .env.example aligned with the Server defaults', () => {
    const example = read('.env.example')
    expect(example).toContain('https://hola.colajs.com')
    expect(example, '不应残留旧产品域名').not.toContain('x.colajs.com')
  })
})
