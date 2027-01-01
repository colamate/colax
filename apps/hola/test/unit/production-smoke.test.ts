/**
 * @name production-smoke.test.ts
 * @description 生产验证脚本纯函数单测：OAuth state 落地应用解析、Release 资产清单与校验文件覆盖。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

function readRepo(relative: string): string {
  return readFileSync(resolve(repoRoot, relative), 'utf8')
}

import {
  expectedReleaseAssets,
  parseChecksumFile,
  parseOAuthStatePayload,
  validateChecksumCoverage,
  validateOAuthStartLocation,
  validateReleaseAssets,
  verifyReleaseAssetDownloadable,
} from '@root/scripts/verify-production.mjs'

function stateLocation(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('state', `${encoded}.signature`)
  return url.toString()
}

describe('生产验证：OAuth state 落地应用', () => {
  it('解析 Hola 与 ucenter 的 state 负载', () => {
    const hola = stateLocation({ p: 'google', m: 'login', r: '/', a: 'hola', n: 'n', e: 1 })
    expect(parseOAuthStatePayload(hola)).toMatchObject({ a: 'hola', r: '/' })
    expect(validateOAuthStartLocation(hola, 'hola', '/')).toEqual([])

    const legacy = stateLocation({ p: 'google', m: 'login', r: '/', n: 'n', e: 1 })
    expect(validateOAuthStartLocation(legacy, 'ucenter', '/')).toEqual([])
    expect(validateOAuthStartLocation(hola, 'ucenter', '/')).toEqual([
      'state 落地应用异常：hola，期望 ucenter',
    ])
  })

  it('拒绝非 Google 跳转与错误 redirect', () => {
    const location = stateLocation({ p: 'google', m: 'login', r: '/evil', a: 'hola' })
    const errors = validateOAuthStartLocation(location, 'hola', '/')
    expect(errors).toContain('state redirect 异常：/evil，期望 /')
    expect(validateOAuthStartLocation('https://evil.example.com/auth', 'hola', '/')).toContain(
      '授权跳转未指向 Google：evil.example.com',
    )
  })
})

describe('生产验证：Release 资产与校验文件', () => {
  const version = '1.2.3'

  it('要求统一版与 Online 版三平台安装包齐全', () => {
    expect(expectedReleaseAssets(version)).toEqual([
      'Hola_1.2.3_aarch64.dmg',
      'Hola_1.2.3_amd64.deb',
      'Hola_1.2.3_x64-setup.exe',
      'Hola-Online_1.2.3_aarch64.dmg',
      'Hola-Online_1.2.3_amd64.deb',
      'Hola-Online_1.2.3_x64-setup.exe',
    ])

    const assets = expectedReleaseAssets(version).map((name) => ({ name, size: 4096 }))
    assets.push({ name: 'SHA256SUMS.txt', size: 512 })
    expect(validateReleaseAssets(assets, version)).toEqual([])

    const missingOnline = assets.filter((asset) => !asset.name.startsWith('Hola-Online_'))
    const errors = validateReleaseAssets(missingOnline, version)
    expect(errors).toHaveLength(3)
    expect(errors[0]).toContain('Hola-Online_')
  })

  it('拒绝统一版旧连字符命名，必须与 Tauri 实际产物 Hola_ 一致', () => {
    const legacyAssets = [
      'Hola-1.2.3_aarch64.dmg',
      'Hola-1.2.3_amd64.deb',
      'Hola-1.2.3_x64-setup.exe',
      'Hola-Online_1.2.3_aarch64.dmg',
      'Hola-Online_1.2.3_amd64.deb',
      'Hola-Online_1.2.3_x64-setup.exe',
      'SHA256SUMS.txt',
    ].map((name) => ({ name, size: 4096 }))
    expect(validateReleaseAssets(legacyAssets, version)).toEqual([
      '缺少 Release 资产：Hola_1.2.3_aarch64.dmg',
      '缺少 Release 资产：Hola_1.2.3_amd64.deb',
      '缺少 Release 资产：Hola_1.2.3_x64-setup.exe',
    ])
  })

  it('使用 Range GET 验证安装包可下载，拒绝 HEAD 401 与异常体积', async () => {
    const calls: Array<{ method?: string; headers?: Record<string, string> }> = []
    const okFetch = (async (_url: string, init: RequestInit) => {
      calls.push({ method: init.method, headers: init.headers as Record<string, string> })
      return new Response(null, {
        status: 206,
        headers: { 'content-range': 'bytes 0-1023/2048' },
      })
    }) as typeof fetch
    await verifyReleaseAssetDownloadable(
      'https://github.com/example/releases/download/v1/Hola_1.2.3_aarch64.dmg',
      'Hola_1.2.3_aarch64.dmg',
      { authorization: 'Bearer test' },
      okFetch,
    )
    expect(calls[0]?.method).toBe('GET')
    expect(calls[0]?.headers?.range).toBe('bytes=0-1023')
    expect(calls[0]?.headers?.authorization).toBe('Bearer test')

    const unauthorizedFetch = (async () => new Response(null, { status: 401 })) as typeof fetch
    await expect(
      verifyReleaseAssetDownloadable(
        'https://github.com/example/releases/download/v1/Hola_1.2.3_aarch64.dmg',
        'Hola_1.2.3_aarch64.dmg',
        {},
        unauthorizedFetch,
      ),
    ).rejects.toThrow('Hola_1.2.3_aarch64.dmg HTTP 401')

    const smallFetch = (async () =>
      new Response(null, {
        status: 200,
        headers: { 'content-length': '512' },
      })) as typeof fetch
    await expect(
      verifyReleaseAssetDownloadable(
        'https://github.com/example/releases/download/v1/Hola_1.2.3_aarch64.dmg',
        'Hola_1.2.3_aarch64.dmg',
        {},
        smallFetch,
      ),
    ).rejects.toThrow('Hola_1.2.3_aarch64.dmg size=512')
  })

  it('解析 sha256sum 输出并拒绝缺漏或引用不存在文件', () => {
    const expected = expectedReleaseAssets(version)
    const first = expected[0]
    if (first === undefined) throw new Error('缺少首个安装包')
    const lines = [
      ...expected.map((name) => `${'a'.repeat(64)}  ${name}`),
      `${'b'.repeat(64)}  SHA256SUMS.txt`,
    ]
    const checksums = parseChecksumFile(lines.join('\n'))
    expect(checksums.get(first)).toBe('a'.repeat(64))
    const assets = [...expected, 'SHA256SUMS.txt'].map((name) => ({ name }))
    expect(validateChecksumCoverage(checksums, assets, version)).toEqual([])

    checksums.delete(first)
    checksums.set('Hola-1.2.3_other.deb', 'c'.repeat(64))
    const errors = validateChecksumCoverage(checksums, assets, version)
    expect(errors).toContain(`SHA256SUMS.txt 缺少条目：${first}`)
    expect(errors).toContain('SHA256SUMS.txt 引用了不存在的资产：Hola-1.2.3_other.deb')
    expect(() => parseChecksumFile('not-a-valid-line')).toThrow('校验文件行格式错误')
  })
})

describe('生产验证：部署配置与工作流', () => {
  it('云端 API 同时配置 Hola 与 ucenter 回调前端地址', () => {
    const wrangler = readRepo('apps/server/wrangler.jsonc')
    expect(wrangler).toContain('"APP_PUBLIC_URL": "https://ucenter.colamuse.com"')
    expect(wrangler).toContain('"HOLA_PUBLIC_URL": "https://hola.colamuse.com"')
    expect(readRepo('.env.example')).toContain('HOLA_PUBLIC_URL=http://127.0.0.1:5175')
  })

  it('桌面 Release 完成后自动验证生产在线版与桌面安装包', () => {
    const workflow = readRepo('.github/workflows/production-smoke.yml')
    expect(workflow).toContain('workflow_run')
    expect(workflow).toContain("workflows: ['Desktop Release']")
    expect(workflow).toContain('verify-production.mjs --online')
    expect(workflow).toContain('verify-production.mjs --release')
    expect(workflow).toContain('codesign --verify --deep --strict')
    expect(workflow).toContain('Hola-Online_')
    expect(workflow).toContain('SHA256SUMS.txt')
    expect(readRepo('package.json')).toContain('verify:production:online')
    expect(readRepo('package.json')).toContain('verify:production:release')
  })

  it('桌面统一版与 Hola Online 配置版本与根版本一致并共用 OAuth 导航插件', () => {
    const rootVersion = (JSON.parse(readRepo('package.json')) as { version: string }).version
    for (const relative of [
      'apps/hola/src-tauri/tauri.conf.json',
      'apps/hola/src-tauri/tauri.online.conf.json',
    ]) {
      const config = JSON.parse(readRepo(relative)) as { version: string }
      expect(config.version).toBe(rootVersion)
    }
    expect(readRepo('apps/hola/src-tauri/src/main.rs')).toContain('oauth_navigation::plugin()')
    expect(readRepo('apps/hola/src-tauri/Cargo.toml')).toContain(`version = "${rootVersion}"`)
  })
})
