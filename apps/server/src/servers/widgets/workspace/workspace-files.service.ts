/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'

import { badRequest, forbidden, notFound } from '../../common/libs/app-error.js'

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

/** 供路由校验路径参数时复用的分隔符常量。 */
export const WORKSPACE_SEPARATOR = sep
