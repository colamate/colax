/**
 * @name hub.validation.ts
 * @description Hub 资产的纯校验逻辑：语义化版本、明文密钥检测、安全 URL 与 manifest 静态探测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash } from 'node:crypto'

import { badRequest } from '@common/libs/app-error.js'
import { isPrivateHost } from '@widget/openbot/assets/asset.source.js'

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/
const SECRET_PREFIX_RE =
  /\b(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{16,}|AIza[0-9A-Za-z_-]{30,})\b/
const SENSITIVE_KEY_RE =
  /(api[_-]?key|secret|token|password|passwd|private[_-]?key|authorization|credential)/i
const PLACEHOLDER_RE = /^\$\{HUB_SECRET:[A-Z0-9_]+\}$/
const SHELL_META_RE = /[;&|`$<>()\n\r]/
const MAX_MANIFEST_BYTES = 256 * 1024

/** 校验 Hub 资产名格式：`^[a-z0-9][a-z0-9._-]{1,63}$`。 */
export function isValidAssetName(name: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{1,63}$/.test(name)
}

/** 比较两个语义化版本，返回 -1 / 0 / 1；prerelease 低于同版本正式版。 */
export function compareSemver(left: string, right: string): number {
  const a = SEMVER_RE.exec(left)
  const b = SEMVER_RE.exec(right)
  if (a === null || b === null) {
    throw badRequest('版本号必须符合语义化 x.y.z 格式', 'HUB_VERSION_INVALID')
  }
  for (let i = 1; i <= 3; i++) {
    const diff = Number(a[i]) - Number(b[i])
    if (diff !== 0) return diff < 0 ? -1 : 1
  }
  const preA = a[4]
  const preB = b[4]
  if (preA === undefined && preB === undefined) return 0
  if (preA === undefined) return 1
  if (preB === undefined) return -1
  return preA.localeCompare(preB) > 0 ? 1 : preA.localeCompare(preB) < 0 ? -1 : 0
}

/** 递归检查 manifest 是否包含明文密钥或可疑敏感字段值。 */
export function findPlaintextSecret(value: unknown, key = ''): string | null {
  if (typeof value === 'string') {
    if (PLACEHOLDER_RE.test(value.trim())) return null
    if (SECRET_PREFIX_RE.test(value)) return key || 'manifest'
    if (SENSITIVE_KEY_RE.test(key) && value.trim() !== '' && value.length >= 8) {
      return key
    }
    return null
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findPlaintextSecret(item, key)
      if (found !== null) return found
    }
    return null
  }
  if (value !== null && typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      const found = findPlaintextSecret(child, childKey)
      if (found !== null) return found
    }
  }
  return null
}

/** 校验 Hub sourceUrl：仅 https 且不得指向本机/私网/元数据地址。 */
export function assertSafeHubUrl(raw: string | null | undefined): void {
  if (raw === undefined || raw === null || raw.trim() === '') return
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw badRequest('sourceUrl 不是合法 URL', 'HUB_URL_INVALID')
  }
  if (url.protocol !== 'https:') {
    throw badRequest('sourceUrl 仅支持 https', 'HUB_URL_INVALID')
  }
  if (url.username !== '' || url.password !== '') {
    throw badRequest('sourceUrl 不能包含用户名或密码', 'HUB_URL_INVALID')
  }
  if (isPrivateHost(url.hostname, 'cloud')) {
    throw badRequest('sourceUrl 指向本机或私网地址，已拒绝', 'HUB_URL_FORBIDDEN')
  }
}

/** 校验 MCP manifest 的命令与参数，拒绝绝对路径越界和 shell 元字符。 */
export function assertSafeMcpCommand(manifest: Record<string, unknown>): void {
  const command = manifest.command
  if (typeof command === 'string' && command.trim() !== '') {
    if (command.startsWith('/') || command.startsWith('..') || SHELL_META_RE.test(command)) {
      throw badRequest('MCP command 不允许绝对路径或 shell 元字符', 'HUB_MANIFEST_INVALID')
    }
  }
  const args = manifest.args
  if (Array.isArray(args)) {
    for (const arg of args) {
      if (typeof arg === 'string' && (arg.startsWith('/') || SHELL_META_RE.test(arg))) {
        throw badRequest('MCP args 不允许绝对路径或 shell 元字符', 'HUB_MANIFEST_INVALID')
      }
    }
  }
}

/**
 * 静态校验 manifest：大小上限、明文密钥、MCP 命令安全与可选 capabilities。
 *
 * @returns 规范化后的 manifest 与 SHA-256 checksum
 * @throws {AppError} 任一校验失败时返回 400 稳定错误码
 */
export function validateHubManifest(manifest: Record<string, unknown>): {
  manifest: Record<string, unknown>
  checksum: string
  capabilities: string[]
} {
  const serialized = JSON.stringify(manifest)
  if (new TextEncoder().encode(serialized).byteLength > MAX_MANIFEST_BYTES) {
    throw badRequest('manifest 超过 256 KiB 上限', 'HUB_MANIFEST_TOO_LARGE')
  }
  const leaked = findPlaintextSecret(manifest)
  if (leaked !== null) {
    throw badRequest(
      `manifest 含明文密钥字段 ${leaked}，请使用 ${'${HUB_SECRET:KEY}'} 占位符`,
      'HUB_SECRET_PLAINTEXT',
    )
  }
  assertSafeMcpCommand(manifest)
  const capabilities = Array.isArray(manifest.capabilities)
    ? manifest.capabilities.filter((item): item is string => typeof item === 'string')
    : []
  return {
    manifest,
    checksum: createHash('sha256').update(serialized).digest('hex'),
    capabilities,
  }
}

/** 对已存储的 manifest 做脱敏，只保留键名与占位符，禁止回传任何密钥值。 */
export function sanitizeManifest(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  const sanitize = (input: unknown, key: string): unknown => {
    if (typeof input === 'string') {
      return SENSITIVE_KEY_RE.test(key) ? '${HUB_SECRET:REDACTED}' : input
    }
    if (Array.isArray(input)) return input.map((item) => sanitize(item, key))
    if (input !== null && typeof input === 'object') {
      return Object.fromEntries(
        Object.entries(input as Record<string, unknown>).map(([childKey, child]) => [
          childKey,
          sanitize(child, childKey),
        ]),
      )
    }
    return input
  }
  return sanitize(value, '') as Record<string, unknown>
}
