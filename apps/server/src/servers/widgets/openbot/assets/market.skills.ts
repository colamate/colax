/**
 * @name market.skills.ts
 * @description skills.sh 搜索与一键导入：从 GitHub 解析技能文件并复用统一 Skill 导入管线。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError, badRequest, notFound } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import { cachedMarketJson, fetchMarketText } from '@widget/openbot/assets/market.http.js'
import {
  normalizeSkillManifest,
  parseSkillMarkdown,
  type SkillFile,
} from '@widget/openbot/assets/skill.manifest.js'
import { importSkill } from '@widget/openbot/assets/skill.service.js'

/** skills.sh 搜索结果项。 */
export interface MarketSkillItem {
  readonly id: string
  readonly source: string
  readonly skillId: string
  readonly name: string
  readonly installs: number
  readonly url: string
}

interface SkillsSearchResponse {
  readonly skills?: unknown
}

interface GitHubTreeResponse {
  readonly tree?: unknown
  readonly truncated?: unknown
}

interface GitHubTreeEntry {
  readonly path: string
  readonly type: string
  readonly size?: number
}

const SKILL_ID_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+$/
const BINARY_EXTENSION =
  /\.(?:png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|bz2|xz|7z|rar|woff2?|ttf|otf|eot|mp3|wav|ogg|mp4|mov|webm|wasm|bin|so|dll|dylib|exe)$/i
const MAX_SUPPORTING_FILES = 40
const MAX_FILE_BYTES = 512 * 1024

function skillsBase(): string {
  return env.ASSET_MARKET_SKILLS_BASE_URL.replace(/\/+$/, '')
}

function githubApiBase(): string {
  return env.ASSET_MARKET_GITHUB_API_BASE_URL.replace(/\/+$/, '')
}

function githubRawBase(): string {
  return env.ASSET_MARKET_GITHUB_RAW_BASE_URL.replace(/\/+$/, '')
}

function githubHeaders(): Record<string, string> {
  return env.ASSET_MARKET_GITHUB_TOKEN === ''
    ? {}
    : { authorization: `Bearer ${env.ASSET_MARKET_GITHUB_TOKEN}` }
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

function parseSkillId(raw: string): {
  source: string
  owner: string
  repo: string
  skillId: string
} {
  const id = raw.trim()
  if (!SKILL_ID_PATTERN.test(id)) {
    throw badRequest('skills.sh 技能 id 格式不正确', 'MARKET_SKILL_ID_INVALID')
  }
  const parts = id.split('/')
  const owner = parts[0] ?? ''
  const repo = parts[1] ?? ''
  const skillId = parts.slice(2).join('/')
  if (owner === '' || repo === '' || skillId === '') {
    throw badRequest('skills.sh 技能 id 格式不正确', 'MARKET_SKILL_ID_INVALID')
  }
  return { source: `${owner}/${repo}`, owner, repo, skillId }
}

/**
 * 搜索 skills.sh 公共搜索接口（不带 Vercel OIDC 认证的公开端点）。
 *
 * @param rawQuery 搜索关键字（至少 2 个字符）
 * @param rawLimit 返回数量上限（1–50，默认 12）
 * @returns 规范化后的技能列表
 * @throws {AppError} 上游失败或响应格式非法时抛出 502
 */
export async function searchMarketSkills(
  rawQuery: string,
  rawLimit?: number,
): Promise<MarketSkillItem[]> {
  const query = rawQuery.trim()
  if (query.length < 2) {
    throw badRequest('搜索关键字至少需要 2 个字符', 'MARKET_QUERY_TOO_SHORT')
  }
  if (query.length > 100) {
    throw badRequest('搜索关键字不能超过 100 个字符', 'MARKET_QUERY_TOO_LONG')
  }
  const limit = Math.min(50, Math.max(1, rawLimit ?? 12))
  const url = `${skillsBase()}/api/search?q=${encodeURIComponent(query)}&limit=${limit}`
  const payload = await cachedMarketJson<SkillsSearchResponse>(url)
  if (!Array.isArray(payload.skills)) {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', 'skills.sh 返回了无法识别的数据')
  }
  const items: MarketSkillItem[] = []
  const seen = new Set<string>()
  for (const raw of payload.skills) {
    if (typeof raw !== 'object' || raw === null) continue
    const record = raw as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    if (id === '' || seen.has(id)) continue
    const parts = id.split('/')
    const source =
      typeof record.source === 'string' && record.source !== ''
        ? record.source
        : parts.slice(0, 2).join('/')
    const skillId =
      typeof record.skillId === 'string' && record.skillId !== ''
        ? record.skillId
        : (parts.at(-1) ?? '')
    const name = typeof record.name === 'string' && record.name !== '' ? record.name : skillId
    if (source === '' || skillId === '' || name === '') continue
    const installs =
      typeof record.installs === 'number' && Number.isFinite(record.installs) ? record.installs : 0
    seen.add(id)
    items.push({
      id,
      source,
      skillId,
      name,
      installs,
      url: new URL(`/${id}`, `${skillsBase()}/`).toString(),
    })
  }
  return items
}

async function fetchGitHubTree(owner: string, repo: string): Promise<GitHubTreeEntry[]> {
  const url = `${githubApiBase()}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/HEAD?recursive=1`
  const response = await fetchMarketText(url, {
    headers: githubHeaders(),
    maxBytes: 4 * 1024 * 1024,
  })
  if (response.status === 404) {
    throw notFound('未在源码仓库中找到该技能', 'MARKET_SKILL_NOT_FOUND')
  }
  if (response.status === 403 || response.status === 429) {
    throw new AppError(429, 'MARKET_RATE_LIMITED', '源码仓库请求过于频繁，请稍后重试')
  }
  if (response.status < 200 || response.status >= 300) {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', `GitHub 返回 HTTP ${response.status}`)
  }
  let payload: GitHubTreeResponse
  try {
    payload = JSON.parse(response.text) as GitHubTreeResponse
  } catch {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', 'GitHub 返回了非法 JSON')
  }
  if (!Array.isArray(payload.tree)) {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', 'GitHub 返回了无法识别的目录树')
  }
  const entries: GitHubTreeEntry[] = []
  for (const raw of payload.tree) {
    if (typeof raw !== 'object' || raw === null) continue
    const record = raw as Record<string, unknown>
    if (
      typeof record.path === 'string' &&
      typeof record.type === 'string' &&
      (record.type === 'blob' || record.type === 'tree')
    ) {
      entries.push({
        path: record.path,
        type: record.type,
        ...(typeof record.size === 'number' ? { size: record.size } : {}),
      })
    }
  }
  return entries
}

function pickSkillMarkdown(entries: readonly GitHubTreeEntry[], skillId: string): string {
  const files = entries.filter(
    (entry) =>
      entry.type === 'blob' && (entry.path === 'SKILL.md' || entry.path.endsWith('/SKILL.md')),
  )
  if (files.length === 0) {
    throw notFound('未在源码仓库中找到 SKILL.md', 'MARKET_SKILL_NOT_FOUND')
  }
  const lower = skillId.toLowerCase()
  const matches = files.filter((entry) => {
    const directory = entry.path.includes('/')
      ? entry.path.slice(0, entry.path.lastIndexOf('/'))
      : ''
    const basename = directory.split('/').at(-1)?.toLowerCase() ?? ''
    return basename === lower || directory.toLowerCase().endsWith(`/${lower}`)
  })
  if (matches.length > 0) {
    return matches.toSorted((a, b) => a.path.length - b.path.length)[0]!.path
  }
  if (files.length === 1) return files[0]!.path
  const root = files.find((entry) => entry.path === 'SKILL.md')
  if (root !== undefined) return root.path
  throw notFound('未在源码仓库中找到匹配的技能目录', 'MARKET_SKILL_NOT_FOUND')
}

async function fetchSupportingFiles(
  owner: string,
  repo: string,
  directory: string,
  skillMarkdownPath: string,
  entries: readonly GitHubTreeEntry[],
): Promise<SkillFile[]> {
  const prefix = directory === '' ? '' : `${directory}/`
  const candidates = entries
    .filter((entry) => {
      if (entry.type !== 'blob' || entry.path === skillMarkdownPath) return false
      if (BINARY_EXTENSION.test(entry.path)) return false
      if (entry.size !== undefined && entry.size > MAX_FILE_BYTES) return false
      if (prefix === '') {
        return /^(references|scripts|assets)\//.test(entry.path)
      }
      return entry.path.startsWith(prefix)
    })
    .toSorted((a, b) => a.path.localeCompare(b.path))
    .slice(0, MAX_SUPPORTING_FILES)
  const files: SkillFile[] = []
  let totalBytes = 0
  for (const entry of candidates) {
    const relative = prefix === '' ? entry.path : entry.path.slice(prefix.length)
    if (relative === '') continue
    const url = `${githubRawBase()}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/HEAD/${encodePath(entry.path)}`
    try {
      const response = await fetchMarketText(url, {
        maxBytes: MAX_FILE_BYTES,
        timeoutMs: 12_000,
      })
      if (response.status < 200 || response.status >= 300) continue
      if (response.text.includes('\0')) continue
      const bytes = new TextEncoder().encode(response.text).byteLength
      if (totalBytes + bytes > MAX_FILE_BYTES) continue
      totalBytes += bytes
      files.push({ path: relative, content: response.text })
    } catch {
      // 单个附属文件拉取失败时保留 SKILL.md 继续导入。
    }
  }
  return files
}

/**
 * 一键导入 skills.sh 技能：读取 GitHub 目录树与技能文件，再走统一 Skill 导入/同步流程。
 *
 * @param ownerId 当前用户 id
 * @param input 技能 id（`owner/repo/skillId`）与启用状态
 * @returns 导入后的 Skill 行
 * @throws {AppError} id 非法、上游失败、技能不存在或重名时抛出
 */
export async function importMarketSkill(ownerId: string, input: { id: string; enabled?: boolean }) {
  const { source, owner, repo, skillId } = parseSkillId(input.id)
  const tree = await fetchGitHubTree(owner, repo)
  const skillMarkdownPath = pickSkillMarkdown(tree, skillId)
  const directory = skillMarkdownPath.includes('/')
    ? skillMarkdownPath.slice(0, skillMarkdownPath.lastIndexOf('/'))
    : ''
  const skillUrl = `${githubRawBase()}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/HEAD/${encodePath(skillMarkdownPath)}`
  const skillResponse = await fetchMarketText(skillUrl, {
    maxBytes: MAX_FILE_BYTES,
    timeoutMs: 12_000,
  })
  if (skillResponse.status < 200 || skillResponse.status >= 300) {
    throw new AppError(
      502,
      'MARKET_UPSTREAM_FAILED',
      `读取技能文件失败（HTTP ${skillResponse.status}）`,
    )
  }
  let manifest
  try {
    const parsed = parseSkillMarkdown(skillResponse.text)
    const files = await fetchSupportingFiles(owner, repo, directory, skillMarkdownPath, tree)
    manifest = normalizeSkillManifest({
      ...parsed,
      files,
      metadata: {
        market: 'skills.sh',
        marketId: input.id,
        marketSource: source,
        repoUrl: `https://github.com/${source}`,
        url: new URL(`/${input.id}`, `${skillsBase()}/`).toString(),
      },
    })
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 400) {
      throw new AppError(502, 'MARKET_UPSTREAM_FAILED', `技能内容无法导入：${error.message}`)
    }
    if (error instanceof AppError) throw error
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', '技能内容无法导入')
  }
  return importSkill(
    ownerId,
    {
      source: { kind: 'inline', manifest },
      ...(input.enabled === undefined ? {} : { enabled: input.enabled }),
    },
    {
      source: 'registry',
      sourceUrl: new URL(`/${input.id}`, `${skillsBase()}/`).toString(),
    },
  )
}
