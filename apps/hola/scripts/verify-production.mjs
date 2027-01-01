/**
 * @name verify-production.mjs
 * @description 生产环境验证：在线版（Hola/API/ucenter）与 GitHub Release 桌面安装包。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(scriptDir, '../../..')
const REQUEST_TIMEOUT_MS = 20_000

export const DEFAULT_ENDPOINTS = {
  hola: 'https://hola.colamuse.com',
  api: 'https://api.colamuse.com',
  ucenter: 'https://ucenter.colamuse.com',
  repo: 'colamate/colax',
}

/**
 * 每个桌面版本应发布的 6 个安装包（统一版 + Online 版 × 三平台）。
 * 统一版 productName 为 `Hola`，Tauri 直接产出 `Hola_<version>_...`；在线版 productName 为 `Hola Online`，
 * 收集脚本只把空格替换为 `-`，因此在线版为 `Hola-Online_<version>_...`。
 */
export function expectedReleaseAssets(version) {
  return [
    `Hola_${version}_aarch64.dmg`,
    `Hola_${version}_amd64.deb`,
    `Hola_${version}_x64-setup.exe`,
    `Hola-Online_${version}_aarch64.dmg`,
    `Hola-Online_${version}_amd64.deb`,
    `Hola-Online_${version}_x64-setup.exe`,
  ]
}

/**
 * 解析 OAuth state 第一段（base64url JSON）以验证落地应用与 redirect。
 *
 * @param {string | null | undefined} location OAuth start 返回的 302 Location
 * @returns {{ p: string, m: string, r: string, a?: string, n: string, e: number }}
 */
export function parseOAuthStatePayload(location) {
  if (!location) throw new Error('缺少 OAuth 授权跳转地址')
  const url = new URL(location)
  const state = url.searchParams.get('state')
  if (!state) throw new Error('授权地址缺少 state')
  const [encoded] = state.split('.')
  if (!encoded) throw new Error('state 格式错误')
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4))
  const parsed = JSON.parse(Buffer.from(normalized + padding, 'base64').toString('utf8'))
  if (!parsed || typeof parsed !== 'object') throw new Error('state 负载不是对象')
  return parsed
}

/**
 * 解析 `sha256sum` 生成的校验文件。
 *
 * @param {string} text SHA256SUMS.txt 内容
 * @returns {Map<string, string>} 文件名 → SHA-256
 */
export function parseChecksumFile(text) {
  const entries = new Map()
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '') continue
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/)
    if (!match) throw new Error(`校验文件行格式错误：${line}`)
    entries.set(match[2].trim(), match[1].toLowerCase())
  }
  return entries
}

/**
 * 校验 Release 资产列表与校验文件覆盖范围。
 *
 * @param {Array<{ name: string, size: number }>} assets Release 资产列表
 * @param {string} version 期望版本
 * @returns {string[]} 错误列表；空数组表示通过
 */
export function validateReleaseAssets(assets, version) {
  const errors = []
  const byName = new Map(assets.map((asset) => [asset.name, asset]))
  for (const expected of expectedReleaseAssets(version)) {
    const asset = byName.get(expected)
    if (!asset) errors.push(`缺少 Release 资产：${expected}`)
    else if (!(asset.size > 1024)) errors.push(`Release 资产大小异常：${expected}`)
  }
  if (!byName.has('SHA256SUMS.txt')) errors.push('缺少 Release 资产：SHA256SUMS.txt')
  return errors
}

/**
 * 校验 SHA256SUMS 覆盖所有安装包且哈希格式合法。
 *
 * @param {Map<string, string>} checksums 解析后的校验映射
 * @param {Array<{ name: string }>} assets Release 资产列表
 * @param {string} version 期望版本
 * @returns {string[]} 错误列表
 */
export function validateChecksumCoverage(checksums, assets, version) {
  const errors = []
  const expected = expectedReleaseAssets(version)
  for (const name of expected) {
    const hash = checksums.get(name)
    if (!hash) errors.push(`SHA256SUMS.txt 缺少条目：${name}`)
    else if (!/^[0-9a-f]{64}$/.test(hash)) errors.push(`SHA256SUMS.txt 哈希格式错误：${name}`)
  }
  for (const name of checksums.keys()) {
    if (name === 'SHA256SUMS.txt') continue
    if (!assets.some((asset) => asset.name === name)) {
      errors.push(`SHA256SUMS.txt 引用了不存在的资产：${name}`)
    }
  }
  return errors
}

/**
 * 校验 OAuth 起始跳转的 state 是否指向期望的落地应用。
 *
 * @param {string} location 302 Location
 * @param {string} expectedApp hola | ucenter
 * @param {string} expectedRedirect 期望的相对 redirect
 * @returns {string[]} 错误列表
 */
export function validateOAuthStartLocation(location, expectedApp, expectedRedirect) {
  const errors = []
  let url
  try {
    url = new URL(location)
  } catch {
    return [`授权跳转地址无效：${location}`]
  }
  if (url.hostname !== 'accounts.google.com') {
    errors.push(`授权跳转未指向 Google：${url.hostname}`)
  }
  try {
    const payload = parseOAuthStatePayload(location)
    if (payload.p !== 'google') errors.push(`state provider 异常：${payload.p}`)
    if (payload.m !== 'login') errors.push(`state mode 异常：${payload.m}`)
    if (payload.r !== expectedRedirect) {
      errors.push(`state redirect 异常：${payload.r}，期望 ${expectedRedirect}`)
    }
    if ((payload.a ?? 'ucenter') !== expectedApp) {
      errors.push(`state 落地应用异常：${payload.a ?? 'ucenter'}，期望 ${expectedApp}`)
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
  }
  return errors
}

function authHeaders(token) {
  return token ? { authorization: `Bearer ${token}` } : {}
}

async function httpFetch(url, init = {}) {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'user-agent': 'colax-production-smoke/1.0', ...init.headers },
  })
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function createReporter() {
  const failures = []
  return {
    failures,
    async check(name, fn) {
      const started = Date.now()
      try {
        await fn()
        console.log(`PASS ${name} (${Date.now() - started}ms)`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        failures.push(`${name}: ${message}`)
        console.error(`FAIL ${name}: ${message}`)
      }
    },
  }
}

/** 验证线上 Hola / API / ucenter 与 OAuth 起始跳转。 */
export async function runOnlineChecks(endpoints = DEFAULT_ENDPOINTS) {
  const reporter = createReporter()
  const { hola, api, ucenter } = endpoints

  await reporter.check('Hola 在线首页可访问', async () => {
    const response = await httpFetch(`${hola}/`)
    assert(response.status === 200, `HTTP ${response.status}`)
    const html = await response.text()
    assert(/id="root"/.test(html), '首页 HTML 缺少应用根节点')
  })

  await reporter.check('Hola OAuth 回调页可访问（SPA 回退）', async () => {
    const response = await httpFetch(`${hola}/auth/callback`)
    assert(response.status === 200, `HTTP ${response.status}`)
    const html = await response.text()
    assert(/id="root"/.test(html), '回调页缺少应用根节点')
  })

  await reporter.check('Hola 同源反代健康检查', async () => {
    const response = await httpFetch(`${hola}/colax-api/healthz`)
    assert(response.status === 200, `HTTP ${response.status}`)
    const body = await response.json()
    assert(body.status === 'ok', `status=${String(body.status)}`)
  })

  await reporter.check('云端 API 健康检查', async () => {
    const response = await httpFetch(`${api}/healthz`)
    assert(response.status === 200, `HTTP ${response.status}`)
    const body = await response.json()
    assert(body.status === 'ok', `status=${String(body.status)}`)
  })

  await reporter.check('ucenter OAuth 回调页可访问', async () => {
    const response = await httpFetch(`${ucenter}/auth/callback`)
    assert(response.status === 200, `HTTP ${response.status}`)
    const type = response.headers.get('content-type') ?? ''
    assert(type.includes('text/html'), `content-type=${type}`)
  })

  await reporter.check('Google OAuth 配置已启用', async () => {
    const response = await httpFetch(`${api}/auth/oauth/providers`)
    assert(response.status === 200, `HTTP ${response.status}`)
    const body = await response.json()
    const google = body.providers?.find((item) => item.provider === 'google')
    assert(google?.configured === true, 'Google provider 未配置')
  })

  await reporter.check('Hola 发起 OAuth 落地 Hola 回调页', async () => {
    const response = await httpFetch(
      `${api}/auth/oauth/google/start?mode=login&redirect=%2F&app=hola`,
      { redirect: 'manual' },
    )
    assert(response.status === 302, `HTTP ${response.status}`)
    const location = response.headers.get('location')
    const errors = validateOAuthStartLocation(location, 'hola', '/')
    assert(errors.length === 0, errors.join('；'))
  })

  await reporter.check('ucenter 默认 OAuth 仍落地 ucenter', async () => {
    const response = await httpFetch(
      `${api}/auth/oauth/google/start?mode=login&redirect=%2Fprofile`,
      {
        redirect: 'manual',
      },
    )
    assert(response.status === 302, `HTTP ${response.status}`)
    const location = response.headers.get('location')
    const errors = validateOAuthStartLocation(location, 'ucenter', '/profile')
    assert(errors.length === 0, errors.join('；'))
  })

  if (reporter.failures.length > 0) {
    throw new Error(`在线版生产验证失败：\n- ${reporter.failures.join('\n- ')}`)
  }
}

/**
 * 使用带 Range 的 GET 验证 Release 安装包可下载且体积正常。
 * GitHub 对 HEAD 请求签发的重定向地址仅适配 HEAD，跨域跟随会返回 401，因此统一改用 Range GET。
 *
 * @param {string} url 安装包下载地址（browser_download_url）
 * @param {string} name 安装包文件名
 * @param {Record<string, string>} headers 初始请求头
 * @param {typeof fetch} [fetchImpl] 可注入请求实现，默认使用 httpFetch
 */
export async function verifyReleaseAssetDownloadable(url, name, headers, fetchImpl = httpFetch) {
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: { ...headers, range: 'bytes=0-1023' },
  })
  if (response.status !== 206 && response.status !== 200) {
    await response.body?.cancel()
    throw new Error(`${name} HTTP ${response.status}`)
  }
  let total = 0
  if (response.status === 206) {
    const match = (response.headers.get('content-range') ?? '').match(/\/(\d+)$/)
    total = match ? Number(match[1]) : 0
  } else {
    total = Number(response.headers.get('content-length') ?? '0')
  }
  await response.body?.cancel()
  assert(total > 1024, `${name} size=${total}`)
}

/** 验证 GitHub Release 的桌面安装包清单、校验和与可下载性。 */
export async function runReleaseChecks(options = {}) {
  const version = options.version ?? readRootVersion()
  const repo = options.repo ?? DEFAULT_ENDPOINTS.repo
  const token = options.token ?? process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN ?? ''
  const tag = `v${version}`
  const reporter = createReporter()
  const headers = { accept: 'application/vnd.github+json', ...authHeaders(token) }

  await reporter.check(`Release ${tag} 已发布`, async () => {
    const response = await httpFetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, {
      headers,
    })
    assert(response.status === 200, `HTTP ${response.status}`)
    const release = await response.json()
    assert(release.tag_name === tag, `tag_name=${release.tag_name}`)
    assert(release.draft === false, 'Release 仍是 draft')
    const errors = validateReleaseAssets(release.assets ?? [], version)
    assert(errors.length === 0, errors.join('；'))
  })

  await reporter.check('SHA256SUMS.txt 覆盖全部安装包', async () => {
    const releaseResponse = await httpFetch(
      `https://api.github.com/repos/${repo}/releases/tags/${tag}`,
      { headers },
    )
    assert(releaseResponse.status === 200, `HTTP ${releaseResponse.status}`)
    const release = await releaseResponse.json()
    const checksumAsset = (release.assets ?? []).find((asset) => asset.name === 'SHA256SUMS.txt')
    assert(checksumAsset, '缺少 SHA256SUMS.txt 资产')
    const download = await httpFetch(checksumAsset.browser_download_url, { headers })
    assert(download.status === 200, `下载校验文件 HTTP ${download.status}`)
    const checksums = parseChecksumFile(await download.text())
    const errors = validateChecksumCoverage(checksums, release.assets ?? [], version)
    assert(errors.length === 0, errors.join('；'))
  })

  await reporter.check('Release 安装包可下载且非空', async () => {
    const releaseResponse = await httpFetch(
      `https://api.github.com/repos/${repo}/releases/tags/${tag}`,
      { headers },
    )
    const release = await releaseResponse.json()
    const expected = expectedReleaseAssets(version)
    for (const name of expected) {
      const asset = (release.assets ?? []).find((item) => item.name === name)
      assert(asset, `缺少资产：${name}`)
      await verifyReleaseAssetDownloadable(asset.browser_download_url, name, headers)
    }
  })

  if (reporter.failures.length > 0) {
    throw new Error(`桌面版生产验证失败：\n- ${reporter.failures.join('\n- ')}`)
  }
}

/** 读取根 package.json 的统一版本号。 */
export function readRootVersion() {
  const parsed = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'))
  if (typeof parsed.version !== 'string' || parsed.version === '') {
    throw new Error('根 package.json 缺少 version')
  }
  return parsed.version
}

function parseCliArgs(argv) {
  const flags = new Set(argv.filter((arg) => arg.startsWith('--')))
  const versionArg = argv.find((arg) => arg.startsWith('--version='))
  return {
    online: flags.has('--online') || (!flags.has('--release') && !flags.has('--online')),
    release: flags.has('--release') || (!flags.has('--release') && !flags.has('--online')),
    version: versionArg ? versionArg.slice('--version='.length) : undefined,
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2))
  const version = args.version ?? process.env.EXPECTED_VERSION ?? readRootVersion()
  const endpoints = {
    hola: process.env.PRODUCTION_HOLA_URL ?? DEFAULT_ENDPOINTS.hola,
    api: process.env.PRODUCTION_API_URL ?? DEFAULT_ENDPOINTS.api,
    ucenter: process.env.PRODUCTION_UCENTER_URL ?? DEFAULT_ENDPOINTS.ucenter,
    repo: process.env.PRODUCTION_REPO ?? DEFAULT_ENDPOINTS.repo,
  }
  console.log(`生产验证版本：${version}`)
  if (args.online) {
    await runOnlineChecks(endpoints)
  }
  if (args.release) {
    await runReleaseChecks({ version, repo: endpoints.repo })
  }
  console.log('生产环境验证全部通过')
}

const isDirectRun =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
