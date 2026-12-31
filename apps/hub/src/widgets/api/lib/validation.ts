/**
 * @name validation.ts
 * @description Hub 表单、manifest、语义化版本与 PRD 关联的纯校验，口径与后端对齐。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { errorMessage } from '@common/config/errors'

export const ASSET_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/
export const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/
export const PRD_REF_PATTERN = /^docs\/prd\/v\d+\.\d+\.\d+_[^/]+\.md$/
export const SECRET_PLACEHOLDER_PATTERN = /^\$\{HUB_SECRET:[A-Z0-9_]+\}$/
export const SECRET_PREFIX_PATTERN =
  /\b(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{16,}|AIza[0-9A-Za-z_-]{30,})\b/
export const SENSITIVE_KEY_PATTERN =
  /(api[_-]?key|secret|token|password|passwd|private[_-]?key|authorization|credential)/i
export const SHELL_META_PATTERN = /[;&|`$<>()\n\r]/

export const MAX_MANIFEST_BYTES = 256 * 1024
export const SECRET_HINT = '敏感字段请使用 ${HUB_SECRET:KEY} 占位符，安装时再补齐'

export interface FieldErrors {
  [field: string]: string | undefined
}

export interface AssetFormValues {
  kind: string
  name: string
  displayName: string
  description: string
  category: string
  tags: string
  version: string
  surface: string
  sourceUrl: string
  manifestText: string
  changelog: string
}

/**
 * 比较两个语义化版本；prerelease 低于同版本正式版。
 *
 * @param left 左侧版本
 * @param right 右侧版本
 * @returns left > right 返回 1，相等返回 0，否则返回 -1
 * @throws 非法版本时返回 undefined 而非抛错，便于表单直接显示
 */
export function compareVersions(left: string, right: string): number | undefined {
  const a = SEMVER_PATTERN.exec(left.trim())
  const b = SEMVER_PATTERN.exec(right.trim())
  if (a === null || b === null) return undefined
  for (let index = 1; index <= 3; index++) {
    const diff = Number(a[index]) - Number(b[index])
    if (diff !== 0) return diff < 0 ? -1 : 1
  }
  const preA = a[4]
  const preB = b[4]
  if (preA === undefined && preB === undefined) return 0
  if (preA === undefined) return 1
  if (preB === undefined) return -1
  return preA.localeCompare(preB)
}

/**
 * 递归检测 manifest 中的明文密钥或可疑敏感键名。
 *
 * @param value 任意 JSON 值
 * @param key 当前字段名
 * @returns 命中的字段名；合法时返回 null
 */
export function findPlaintextSecret(value: unknown, key = ''): string | null {
  if (typeof value === 'string') {
    if (SECRET_PLACEHOLDER_PATTERN.test(value.trim())) return null
    if (SECRET_PREFIX_PATTERN.test(value)) return key || 'manifest'
    if (SENSITIVE_KEY_PATTERN.test(key) && value.trim() !== '' && value.length >= 8) return key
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

export interface ManifestValidationResult {
  manifest?: Record<string, unknown>
  error?: string
  code?: string
}

/**
 * 校验 manifest JSON：大小、对象形态、明文密钥、MCP 命令与来源 URL。
 *
 * @param text 用户在表单中输入的 JSON 文本
 * @param sourceUrl 可选来源地址
 * @returns 解析后的 manifest 或面向用户的中文错误
 */
export function validateManifestText(text: string, sourceUrl = ''): ManifestValidationResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { error: 'manifest 必须是合法 JSON 对象', code: 'HUB_MANIFEST_INVALID' }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: 'manifest 必须是 JSON 对象', code: 'HUB_MANIFEST_INVALID' }
  }
  const serialized = JSON.stringify(parsed)
  if (new TextEncoder().encode(serialized).byteLength > MAX_MANIFEST_BYTES) {
    return { error: 'manifest 超过 256 KiB 上限', code: 'HUB_MANIFEST_TOO_LARGE' }
  }
  const manifest = parsed as Record<string, unknown>
  const leaked = findPlaintextSecret(manifest)
  if (leaked !== null) {
    return {
      error: `manifest 含明文密钥字段 ${leaked}，${SECRET_HINT}`,
      code: 'HUB_SECRET_PLAINTEXT',
    }
  }
  const command = manifest.command
  if (typeof command === 'string' && command.trim() !== '') {
    if (command.startsWith('/') || command.startsWith('..') || SHELL_META_PATTERN.test(command)) {
      return {
        error: 'MCP command 不允许绝对路径或 shell 元字符',
        code: 'HUB_MANIFEST_INVALID',
      }
    }
  }
  if (Array.isArray(manifest.args)) {
    for (const arg of manifest.args) {
      if (typeof arg === 'string' && (arg.startsWith('/') || SHELL_META_PATTERN.test(arg))) {
        return { error: 'MCP args 不允许绝对路径或 shell 元字符', code: 'HUB_MANIFEST_INVALID' }
      }
    }
  }
  const urlError = validateSourceUrl(sourceUrl)
  if (urlError !== undefined) return { error: urlError, code: 'HUB_URL_INVALID' }
  return { manifest }
}

/** 校验来源地址：留空或 https 公网地址合法。 */
export function validateSourceUrl(raw: string): string | undefined {
  const value = raw.trim()
  if (value === '') return undefined
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return '来源地址不是合法 URL'
  }
  if (url.protocol !== 'https:') return '来源地址仅支持 https'
  if (url.username !== '' || url.password !== '') return '来源地址不能包含用户名或密码'
  const host = url.hostname.toLowerCase()
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return '来源地址指向本机或私网，已拒绝'
  }
  return undefined
}

/**
 * 校验创建/编辑资产表单，返回逐字段中文错误。
 *
 * @param values 表单值
 * @returns 字段错误映射，空对象表示通过
 */
export function validateAssetForm(values: AssetFormValues): FieldErrors {
  const errors: FieldErrors = {}
  if (!ASSET_NAME_PATTERN.test(values.name.trim())) {
    errors.name = '名称仅支持小写字母、数字、点、下划线与连字符，长度 2-64'
  }
  const displayName = values.displayName.trim()
  if (displayName.length < 1 || displayName.length > 80) {
    errors.displayName = '展示名称需为 1-80 字'
  }
  if (values.description.length > 500) errors.description = '描述不能超过 500 字'
  const tags = splitTags(values.tags)
  if (tags.length > 8) errors.tags = '标签最多 8 个'
  if (tags.some((tag) => tag.length > 24)) errors.tags = '单个标签不能超过 24 字'
  if (values.version.trim() !== '' && !SEMVER_PATTERN.test(values.version.trim())) {
    errors.version = '版本号必须符合语义化 x.y.z'
  }
  const urlError = validateSourceUrl(values.sourceUrl)
  if (urlError !== undefined) errors.sourceUrl = urlError
  const manifestResult = validateManifestText(values.manifestText)
  if (manifestResult.error !== undefined) errors.manifest = manifestResult.error
  return errors
}

/** 将逗号/空格分隔的标签字符串规范化为数组。 */
export function splitTags(raw: string): string[] {
  return raw
    .split(/[,，\s]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

export interface RequirementFormValues {
  platform: string
  module: string
  title: string
  description: string
  priority: string
}

/** 校验需求提交表单。 */
export function validateRequirementForm(values: RequirementFormValues): FieldErrors {
  const errors: FieldErrors = {}
  const title = values.title.trim()
  if (title.length < 4 || title.length > 120) errors.title = '标题需为 4-120 字'
  if (values.description.trim().length < 1 || values.description.length > 4000) {
    errors.description = '描述需为 1-4000 字'
  }
  return errors
}

/** 校验评论或审核意见长度（1-1000 字）。 */
export function validateComment(body: string): string | undefined {
  const trimmed = body.trim()
  if (trimmed.length < 1 || trimmed.length > 1000) return '请填写 1-1000 字内容'
  return undefined
}

/** 校验管理员关联的 PRD 路径。 */
export function validatePrdRef(raw: string): string | undefined {
  const value = raw.trim()
  if (value === '') return undefined
  return PRD_REF_PATTERN.test(value) ? undefined : 'PRD 路径需匹配 docs/prd/v<semver>_*.md'
}

/** 将错误码统一映射为中文提示。 */
export function mapErrorCode(code: string | undefined, fallback?: string): string {
  return errorMessage(code, fallback)
}
