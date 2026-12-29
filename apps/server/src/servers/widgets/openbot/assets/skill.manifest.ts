/**
 * @name skill.manifest.ts
 * @description Skill manifest 解析、frontmatter 校验与附属文件安全校验。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { badRequest } from '@common/libs/app-error.js'
import { MAX_SKILL_BYTES, MAX_SKILL_FILES } from '@widget/openbot/assets/asset.runtime.js'

const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_NAME_LENGTH = 64
const MAX_DESCRIPTION_LENGTH = 500

/** Skill 附属文本文件。 */
export interface SkillFile {
  readonly path: string
  readonly content: string
}

/** 规范化后的 Skill manifest。 */
export interface SkillManifest {
  readonly format: 'hola-skill/v1'
  readonly name: string
  readonly description: string
  readonly version: string
  readonly content: string
  readonly files: readonly SkillFile[]
  readonly invocation: {
    readonly modelInvocable: boolean
    readonly userInvocable: boolean
  }
  readonly metadata?: Record<string, unknown>
}

interface Frontmatter {
  readonly values: Record<string, string>
  readonly body: string
  readonly present: boolean
}

function unquote(value: string): string {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

/** 解析 SKILL.md 的简单 YAML frontmatter；不支持嵌套结构，足以覆盖 DSH skill 元数据。 */
function parseFrontmatter(content: string): Frontmatter {
  const normalized = content.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { values: {}, body: normalized, present: false }
  }
  const end = normalized.indexOf('\n---', 4)
  if (end < 0) {
    return { values: {}, body: normalized, present: false }
  }
  const header = normalized.slice(4, end)
  const restIndex = normalized.indexOf('\n', end + 4)
  const body = restIndex >= 0 ? normalized.slice(restIndex + 1) : ''
  const values: Record<string, string> = {}
  let lastKey = ''
  for (const rawLine of header.split('\n')) {
    if (rawLine.trim() === '' || rawLine.trim().startsWith('#')) continue
    if (/^\s+/.test(rawLine) && lastKey !== '') {
      values[lastKey] = `${values[lastKey] ?? ''} ${rawLine.trim()}`.trim()
      continue
    }
    const separator = rawLine.indexOf(':')
    if (separator <= 0) continue
    const key = rawLine.slice(0, separator).trim()
    const value = unquote(rawLine.slice(separator + 1))
    values[key] = value
    lastKey = key
  }
  return { values, body, present: true }
}

function parseFrontmatterBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback
  const normalized = value.trim().toLowerCase()
  if (['true', 'yes', 'on', '1'].includes(normalized)) return true
  if (['false', 'no', 'off', '0'].includes(normalized)) return false
  return fallback
}

function assertKebabName(name: string, code = 'SKILL_NAME_INVALID'): void {
  if (name.length === 0 || name.length > MAX_NAME_LENGTH || !SKILL_NAME_PATTERN.test(name)) {
    throw badRequest(
      'Skill 名称必须为 kebab-case（小写字母、数字与连字符），且不超过 64 个字符',
      code,
    )
  }
}

function validateRelativePath(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  if (
    normalized === '' ||
    normalized.startsWith('/') ||
    normalized.includes('\0') ||
    /^[A-Za-z]:/.test(normalized)
  ) {
    throw badRequest(`Skill 文件路径不合法：${path}`, 'SKILL_FILE_PATH_INVALID')
  }
  const segments = normalized.split('/')
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw badRequest(`Skill 文件路径不合法：${path}`, 'SKILL_FILE_PATH_INVALID')
  }
  if (normalized.length > 200) {
    throw badRequest('Skill 文件路径过长', 'SKILL_FILE_PATH_INVALID')
  }
  return normalized
}

function normalizeFiles(raw: unknown): SkillFile[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) {
    throw badRequest('Skill files 必须是数组', 'SKILL_MANIFEST_INVALID')
  }
  if (raw.length > MAX_SKILL_FILES) {
    throw badRequest(`Skill 附属文件不能超过 ${MAX_SKILL_FILES} 个`, 'SKILL_TOO_MANY_FILES')
  }
  const files: SkillFile[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      throw badRequest('Skill 文件项必须是对象', 'SKILL_MANIFEST_INVALID')
    }
    const record = item as { path?: unknown; content?: unknown }
    if (typeof record.path !== 'string' || typeof record.content !== 'string') {
      throw badRequest('Skill 文件项必须包含 path 与 content 字符串', 'SKILL_MANIFEST_INVALID')
    }
    const path = validateRelativePath(record.path)
    if (seen.has(path)) {
      throw badRequest(`Skill 文件路径重复：${path}`, 'SKILL_FILE_PATH_DUPLICATE')
    }
    seen.add(path)
    files.push({ path, content: record.content })
  }
  return files
}

function ensureFrontmatter(manifest: {
  name: string
  description: string
  version: string
  content: string
}): { content: string; modelInvocable: boolean; userInvocable: boolean } {
  const parsed = parseFrontmatter(manifest.content)
  if (!parsed.present) {
    const cleaned = manifest.content.trim()
    if (cleaned === '') {
      throw badRequest('Skill 内容不能为空', 'SKILL_CONTENT_EMPTY')
    }
    const content = `---\nname: ${manifest.name}\ndescription: ${JSON.stringify(manifest.description)}\nversion: ${manifest.version}\n---\n\n${cleaned}\n`
    return { content, modelInvocable: true, userInvocable: true }
  }
  const frontmatterName = parsed.values.name ?? ''
  const frontmatterDescription = parsed.values.description ?? ''
  if (!SKILL_NAME_PATTERN.test(frontmatterName)) {
    throw badRequest('SKILL.md frontmatter 缺少合法 name', 'SKILL_FRONTMATTER_INVALID')
  }
  if (frontmatterName !== manifest.name) {
    throw badRequest(
      `SKILL.md frontmatter name (${frontmatterName}) 与 manifest name (${manifest.name}) 不一致`,
      'SKILL_FRONTMATTER_INVALID',
    )
  }
  if (frontmatterDescription.trim() === '') {
    throw badRequest('SKILL.md frontmatter 缺少 description', 'SKILL_FRONTMATTER_INVALID')
  }
  return {
    content: manifest.content,
    modelInvocable: !parseFrontmatterBoolean(parsed.values['disable-model-invocation'], false),
    userInvocable: parseFrontmatterBoolean(parsed.values['user-invocable'], true),
  }
}

/**
 * 将纯 SKILL.md 文本解析为规范化 manifest。
 *
 * @param content 粘贴的 SKILL.md 文本
 * @returns 规范化 manifest
 * @throws {AppError} frontmatter 缺少必要字段或名称非法时抛出 400
 */
export function parseSkillMarkdown(content: string): SkillManifest {
  const parsed = parseFrontmatter(content)
  if (!parsed.present) {
    throw badRequest('SKILL.md 缺少 YAML frontmatter', 'SKILL_FRONTMATTER_INVALID')
  }
  const name = parsed.values.name ?? ''
  const description = parsed.values.description ?? ''
  assertKebabName(name)
  if (description.trim() === '') {
    throw badRequest('SKILL.md frontmatter 缺少 description', 'SKILL_FRONTMATTER_INVALID')
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    throw badRequest('Skill description 不能超过 500 个字符', 'SKILL_DESCRIPTION_TOO_LONG')
  }
  const version = parsed.values.version?.trim() || '0.0.0'
  const modelInvocable = !parseFrontmatterBoolean(parsed.values['disable-model-invocation'], false)
  const userInvocable = parseFrontmatterBoolean(parsed.values['user-invocable'], true)
  // 保留完整 SKILL.md 文本（含 frontmatter），DSH 直接读取该文件。
  const normalized = content.replace(/\r\n/g, '\n')
  return {
    format: 'hola-skill/v1',
    name,
    description,
    version,
    content: normalized,
    files: [],
    invocation: { modelInvocable, userInvocable },
  }
}

/**
 * 校验并规范化 Skill manifest 对象。
 *
 * @param input 用户粘贴/URL 拉取的 manifest JSON
 * @returns 规范化 manifest
 * @throws {AppError} 字段缺失、非法或超出限制时抛出 400
 */
export function normalizeSkillManifest(input: unknown): SkillManifest {
  if (typeof input === 'string') {
    return parseSkillMarkdown(input)
  }
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw badRequest('Skill manifest 必须是对象或 SKILL.md 文本', 'SKILL_MANIFEST_INVALID')
  }
  const record = input as Record<string, unknown>
  const rawContent = typeof record.content === 'string' ? record.content : ''
  if (rawContent.trim() === '') {
    throw badRequest('Skill manifest 缺少 content（SKILL.md 正文）', 'SKILL_CONTENT_EMPTY')
  }
  const parsedFrontmatter = parseFrontmatter(rawContent)
  const name =
    typeof record.name === 'string' ? record.name.trim() : (parsedFrontmatter.values.name ?? '')
  const description =
    typeof record.description === 'string'
      ? record.description.trim()
      : (parsedFrontmatter.values.description ?? '')
  assertKebabName(name)
  if (description === '') {
    throw badRequest('Skill 缺少 description', 'SKILL_DESCRIPTION_REQUIRED')
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    throw badRequest('Skill description 不能超过 500 个字符', 'SKILL_DESCRIPTION_TOO_LONG')
  }
  const version =
    typeof record.version === 'string' && record.version.trim() !== ''
      ? record.version.trim().slice(0, 64)
      : parsedFrontmatter.values.version?.trim() || '0.0.0'
  const files = normalizeFiles(record.files)
  const normalizedContent = ensureFrontmatter({
    name,
    description,
    version,
    content: rawContent,
  })
  const invocationInput =
    typeof record.invocation === 'object' && record.invocation !== null
      ? (record.invocation as { model?: unknown; user?: unknown })
      : undefined
  const modelInvocable =
    typeof invocationInput?.model === 'boolean'
      ? invocationInput.model
      : normalizedContent.modelInvocable
  const userInvocable =
    typeof invocationInput?.user === 'boolean'
      ? invocationInput.user
      : normalizedContent.userInvocable
  const metadata =
    typeof record.metadata === 'object' && record.metadata !== null
      ? (record.metadata as Record<string, unknown>)
      : undefined
  const manifest: SkillManifest = {
    format: 'hola-skill/v1',
    name,
    description,
    version,
    content: normalizedContent.content,
    files,
    invocation: { modelInvocable, userInvocable },
    ...(metadata === undefined ? {} : { metadata }),
  }
  assertSkillSize(manifest)
  return manifest
}

/**
 * 检查 Skill 体积上限。
 *
 * @param manifest 规范化 manifest
 * @throws {AppError} 超过 1 MiB 时抛出 400
 */
export function assertSkillSize(manifest: SkillManifest): void {
  const encoder = new TextEncoder()
  const bytes =
    encoder.encode(manifest.content).byteLength +
    manifest.files.reduce(
      (sum, file) =>
        sum + encoder.encode(file.path).byteLength + encoder.encode(file.content).byteLength,
      0,
    )
  if (bytes > MAX_SKILL_BYTES) {
    throw badRequest('Skill 内容超过 1 MiB 大小限制', 'SKILL_TOO_LARGE')
  }
}

/**
 * 从数据库行读取 Skill manifest；兼容历史 config.instructions 技能。
 *
 * @param row 技能行（含 manifest 与 config）
 * @returns 规范化 manifest；无可用内容时返回 null
 */
export function readSkillManifest(row: {
  name: string
  manifest?: unknown
  config?: unknown
}): SkillManifest | null {
  if (row.manifest !== null && row.manifest !== undefined) {
    const candidate = row.manifest
    if (typeof candidate === 'object' && !Array.isArray(candidate)) {
      const record = candidate as Record<string, unknown>
      if (typeof record.content === 'string' && typeof record.name === 'string') {
        return {
          format: 'hola-skill/v1',
          name: record.name,
          description: typeof record.description === 'string' ? record.description : '',
          version: typeof record.version === 'string' ? record.version : '0.0.0',
          content: record.content,
          files: Array.isArray(record.files)
            ? (record.files as Array<{ path: string; content: string }>)
            : [],
          invocation:
            typeof record.invocation === 'object' && record.invocation !== null
              ? (record.invocation as { modelInvocable: boolean; userInvocable: boolean })
              : { modelInvocable: true, userInvocable: true },
          ...(typeof record.metadata === 'object' && record.metadata !== null
            ? { metadata: record.metadata as Record<string, unknown> }
            : {}),
        }
      }
    }
  }
  return null
}

/**
 * 从 Skill manifest/config 中提取指令正文（供 `/技能名` 展开）。
 *
 * @param row 技能行
 * @returns 指令正文；缺失时返回空字符串
 */
export function skillInstructionsOf(row: { manifest?: unknown; config?: unknown }): string {
  const manifest = readSkillManifest({ name: '', manifest: row.manifest })
  if (manifest !== null) {
    const parsed = parseFrontmatter(manifest.content)
    return parsed.body.trim() !== '' ? parsed.body.trim() : manifest.content.trim()
  }
  if (typeof row.config !== 'object' || row.config === null) return ''
  const record = row.config as Record<string, unknown>
  for (const key of ['instructions', 'prompt', 'content']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}
