/**
 * @name workspace-files.service.ts
 * @description 右侧栏文件树的一行。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'

import { badRequest, forbidden, notFound } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'

/** 云端 D1 没有持久磁盘，工作区文件与终端能力明确降级为 400。 */
function assertLocalWorkspaceFs(): void {
  if (env.STORAGE_DRIVER === 'd1') {
    throw badRequest(
      '云端会话暂不支持浏览或修改工作区文件、执行终端命令，请使用桌面端或本地模式',
      'WORKSPACE_CLOUD_UNSUPPORTED',
    )
  }
}

/** 右侧栏文件树的一行。 */
export interface WorkspaceEntry {
  readonly name: string
  readonly path: string
  readonly kind: 'file' | 'directory' | 'other'
  readonly hidden: boolean
}

/** 一次目录列举结果。 */
export interface WorkspaceListing {
  readonly root: string
  readonly path: string
  readonly entries: WorkspaceEntry[]
}

/** 文件预览结果；二进制或超限时 content 为空。 */
export interface WorkspaceFile {
  readonly path: string
  readonly name: string
  readonly size: number
  readonly content: string | null
  readonly binary: boolean
  readonly truncated: boolean
}

const MAX_ENTRIES = 1000
const MAX_PREVIEW_BYTES = 512 * 1024

function workspaceRoot(session: { workspaceDir: string | null }): string {
  if (session.workspaceDir === null || session.workspaceDir === '') {
    throw badRequest('当前会话没有可浏览的工作目录', 'SESSION_WORKSPACE_MISSING')
  }
  return session.workspaceDir
}

function within(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

async function resolveInside(rootPath: string, requested?: string): Promise<string> {
  const root = await realpath(rootPath)
  const candidate = requested === undefined || requested === '' ? root : resolve(root, requested)
  let target: string
  try {
    target = await realpath(candidate)
  } catch {
    throw notFound('文件或目录不存在', 'WORKSPACE_PATH_NOT_FOUND')
  }
  if (!within(root, target)) {
    throw forbidden('只能浏览当前会话工作区内的文件', 'WORKSPACE_PATH_OUTSIDE')
  }
  return target
}

/**
 * 列出会话工作区内的一层目录。
 *
 * @param session 会话（提供 workspaceDir）
 * @param requested 绝对路径或相对工作区根的路径；省略时列根目录
 * @returns 根、当前目录与排序后的条目
 */
export async function listWorkspace(
  session: { workspaceDir: string | null },
  requested?: string,
): Promise<WorkspaceListing> {
  assertLocalWorkspaceFs()
  const root = await realpath(workspaceRoot(session))
  const target = await resolveInside(root, requested)
  const info = await stat(target)
  if (!info.isDirectory()) {
    throw badRequest('该路径不是目录', 'WORKSPACE_NOT_DIRECTORY')
  }
  const dirents = await readdir(target, { withFileTypes: true })
  const entries: WorkspaceEntry[] = dirents
    .slice(0, MAX_ENTRIES)
    .map((dirent) => {
      const path = join(target, dirent.name)
      return {
        name: dirent.name,
        path,
        kind: (dirent.isDirectory()
          ? 'directory'
          : dirent.isFile()
            ? 'file'
            : 'other') as WorkspaceEntry['kind'],
        hidden: dirent.name.startsWith('.'),
      }
    })
    .sort((left, right) => {
      if (left.kind !== right.kind) {
        if (left.kind === 'directory') return -1
        if (right.kind === 'directory') return 1
      }
      return left.name.localeCompare(right.name, 'zh-CN')
    })
  return { root, path: target, entries }
}

/**
 * 读取工作区内的文本文件用于右侧栏预览。
 * 只返回 UTF-8 文本；二进制与超过 512KB 的文件标记为不可预览。
 *
 * @param session 会话（提供 workspaceDir）
 * @param requested 文件绝对路径或相对工作区根的路径
 * @returns 文件名、大小与可预览内容
 */
export async function readWorkspaceFile(
  session: { workspaceDir: string | null },
  requested: string,
): Promise<WorkspaceFile> {
  assertLocalWorkspaceFs()
  const root = await realpath(workspaceRoot(session))
  const target = await resolveInside(root, requested)
  const info = await stat(target)
  if (!info.isFile()) {
    throw badRequest('该路径不是文件', 'WORKSPACE_NOT_FILE')
  }
  const size = info.size
  if (size > MAX_PREVIEW_BYTES) {
    return {
      path: target,
      name: basename(target),
      size,
      content: null,
      binary: false,
      truncated: true,
    }
  }
  const buffer = await readFile(target)
  const binary = buffer.includes(0)
  return {
    path: target,
    name: basename(target),
    size,
    content: binary ? null : buffer.toString('utf8'),
    binary,
    truncated: false,
  }
}

export interface WorkspaceSearchMatch {
  readonly path: string
  readonly name: string
  readonly kind: 'file' | 'directory'
  readonly line: number | null
  readonly snippet: string
}

export interface WorkspaceSearchResult {
  readonly query: string
  readonly matches: readonly WorkspaceSearchMatch[]
}

export interface WorkspaceRawFile {
  readonly name: string
  readonly mimeType: string
  readonly size: number
  readonly buffer: Buffer
}

const MAX_RAW_BYTES = 10 * 1024 * 1024
const MAX_SEARCH_FILES = 2000
const MAX_SEARCH_MATCHES = 50

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

/** 按扩展名推断预览 MIME，未知类型回退二进制流。 */
export function guessWorkspaceMime(path: string): string {
  return MIME_BY_EXT[extname(path).toLowerCase()] ?? 'application/octet-stream'
}

/**
 * 递归搜索工作区文件名与文本内容（大小写不敏感，跳过隐藏目录/node_modules）。
 * 文件数上限 2000，命中上限 50，二进制文件只按文件名匹配。
 */
export async function searchWorkspace(
  session: { workspaceDir: string | null },
  query: string,
): Promise<WorkspaceSearchResult> {
  assertLocalWorkspaceFs()
  const term = query.trim()
  if (term === '') return { query: '', matches: [] }
  const root = await realpath(workspaceRoot(session))
  const lowered = term.toLowerCase()
  const matches: WorkspaceSearchMatch[] = []
  let visited = 0

  const walk = async (dir: string): Promise<void> => {
    if (matches.length >= MAX_SEARCH_MATCHES || visited >= MAX_SEARCH_FILES) return
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (matches.length >= MAX_SEARCH_MATCHES || visited >= MAX_SEARCH_FILES) return
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name.toLowerCase().includes(lowered)) {
          matches.push({
            path: full,
            name: entry.name,
            kind: 'directory',
            line: null,
            snippet: '目录',
          })
        }
        await walk(full)
        continue
      }
      if (!entry.isFile()) continue
      visited += 1
      if (entry.name.toLowerCase().includes(lowered)) {
        matches.push({
          path: full,
          name: entry.name,
          kind: 'file',
          line: null,
          snippet: '文件名匹配',
        })
        continue
      }
      const info = await stat(full).catch(() => null)
      if (info === null || info.size > MAX_PREVIEW_BYTES) continue
      const buffer = await readFile(full).catch(() => null)
      if (buffer === null || buffer.includes(0)) continue
      const lines = buffer.toString('utf8').split('\n')
      for (const [index, line] of lines.entries()) {
        if (line.toLowerCase().includes(lowered)) {
          matches.push({
            path: full,
            name: entry.name,
            kind: 'file',
            line: index + 1,
            snippet: line.trim().slice(0, 160),
          })
          break
        }
      }
    }
  }
  await walk(root)
  return { query: term, matches }
}

/** 读取工作区文件原始字节，供图片/PDF 等媒体预览（上限 10MB）。 */
export async function readWorkspaceRaw(
  session: { workspaceDir: string | null },
  requested: string,
): Promise<WorkspaceRawFile> {
  assertLocalWorkspaceFs()
  const root = await realpath(workspaceRoot(session))
  const target = await resolveInside(root, requested)
  const info = await stat(target)
  if (!info.isFile()) throw badRequest('该路径不是文件', 'WORKSPACE_NOT_FILE')
  if (info.size > MAX_RAW_BYTES)
    throw badRequest('文件超过 10MB 预览上限', 'WORKSPACE_FILE_TOO_LARGE')
  const buffer = await readFile(target)
  return {
    name: basename(target),
    mimeType: guessWorkspaceMime(target),
    size: info.size,
    buffer,
  }
}

/** 供路由校验路径参数时复用的分隔符常量。 */
export const WORKSPACE_SEPARATOR = sep
