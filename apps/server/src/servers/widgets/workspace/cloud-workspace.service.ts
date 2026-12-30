/**
 * @name cloud-workspace.service.ts
 * @description 云端（Cloudflare D1）个人工作目录服务：维护每用户根目录、目录列举、新建与会话目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, eq } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaWorkspaces } from '@common/database/schema.js'
import { badRequest, conflict, forbidden, notFound } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import {
  isPathInside,
  joinCloudPath,
  normalizeCloudPath,
  normalizeCloudWorkspaceRoot,
  normalizeDirectoryName,
  personalRootPath,
} from '@widget/workspace/cloud-workspace.path.js'

export type CloudWorkspaceKind = 'personal' | 'directory' | 'session'
export type CloudWorkspaceRow = typeof holaWorkspaces.$inferSelect

/** 目录选择器中的一个子目录。 */
export interface CloudDirectoryOption {
  readonly name: string
  readonly path: string
}

/** 云端目录列举结果，与本地 `listDirectories` 返回结构一致。 */
export interface CloudDirectoryListing {
  readonly path: string
  readonly parent: string | null
  readonly home: string
  readonly directories: readonly CloudDirectoryOption[]
}

const MAX_DIRECTORIES = 500
const PERSONAL_ROOT_NAME = '个人目录'

/** 当前是否为云端 D1 驱动（只有云端启用个人目录表，桌面 SQLite 仍用真实文件系统）。 */
export function isCloudWorkspace(): boolean {
  return env.STORAGE_DRIVER === 'd1'
}

/** 当前云端工作区根路径。 */
export function cloudWorkspaceRoot(): string {
  return normalizeCloudWorkspaceRoot(env.HOLA_SESSION_WORKSPACE_ROOT)
}

async function selectWorkspace(
  ownerId: string,
  path: string,
): Promise<CloudWorkspaceRow | undefined> {
  const [row] = await db
    .select()
    .from(holaWorkspaces)
    .where(and(eq(holaWorkspaces.ownerId, ownerId), eq(holaWorkspaces.path, path)))
    .limit(1)
  return row
}

async function selectPersonal(ownerId: string): Promise<CloudWorkspaceRow | undefined> {
  const [row] = await db
    .select()
    .from(holaWorkspaces)
    .where(and(eq(holaWorkspaces.ownerId, ownerId), eq(holaWorkspaces.kind, 'personal')))
    .limit(1)
  return row
}

async function insertWorkspace(row: {
  id: string
  ownerId: string
  name: string
  path: string
  parentPath: string | null
  kind: CloudWorkspaceKind
}): Promise<void> {
  await db.insert(holaWorkspaces).values(row)
}

/**
 * 确保当前用户拥有个人根目录；并发创建时回读已存在行。
 *
 * @param ownerId 用户 ID
 * @returns 个人根目录行
 */
export async function ensurePersonalWorkspace(ownerId: string): Promise<CloudWorkspaceRow> {
  const existing = await selectPersonal(ownerId)
  if (existing !== undefined) return existing
  const path = personalRootPath(ownerId, cloudWorkspaceRoot())
  const row = {
    id: randomUUID(),
    ownerId,
    name: PERSONAL_ROOT_NAME,
    path,
    parentPath: null,
    kind: 'personal' as const,
  }
  try {
    await insertWorkspace(row)
    return { ...row, createdAt: new Date(), updatedAt: new Date() }
  } catch {
    const raced = (await selectPersonal(ownerId)) ?? (await selectWorkspace(ownerId, path))
    if (raced !== undefined) return raced
    throw new Error('Failed to ensure personal workspace')
  }
}

function resolveRequestedPath(personalPath: string, requested?: string): string {
  if (requested === undefined || requested.trim() === '') return personalPath
  const normalized = normalizeCloudPath(requested)
  if (normalized === null) {
    if (!requested.trim().startsWith('/')) {
      throw badRequest('目录必须为绝对路径', 'FS_PATH_NOT_ABSOLUTE')
    }
    throw forbidden('只能访问个人目录内的目录', 'WORKSPACE_PATH_OUTSIDE_PERSONAL')
  }
  if (!isPathInside(personalPath, normalized)) {
    throw forbidden('只能访问个人目录内的目录', 'WORKSPACE_PATH_OUTSIDE_PERSONAL')
  }
  return normalized
}

/**
 * 列举云端个人目录内的子目录；未传路径时返回个人根目录。
 *
 * @param ownerId 当前用户 ID
 * @param requested 个人根内的绝对路径；省略时使用个人根
 * @returns 当前目录、父目录、个人根与子目录列表
 * @throws {AppError} 路径非法/越界 403，目录不存在 404
 */
export async function listCloudDirectories(
  ownerId: string,
  requested?: string,
): Promise<CloudDirectoryListing> {
  const personal = await ensurePersonalWorkspace(ownerId)
  const targetPath = resolveRequestedPath(personal.path, requested)
  const target =
    targetPath === personal.path ? personal : await selectWorkspace(ownerId, targetPath)
  if (target === undefined) {
    throw notFound('目录不存在', 'FS_DIRECTORY_NOT_FOUND')
  }
  const rows = await db
    .select()
    .from(holaWorkspaces)
    .where(and(eq(holaWorkspaces.ownerId, ownerId), eq(holaWorkspaces.parentPath, targetPath)))
    .orderBy(asc(holaWorkspaces.name))
  const directories = rows
    .filter((row) => row.kind === 'directory')
    .slice(0, MAX_DIRECTORIES)
    .map((row) => ({ name: row.name, path: row.path }))
  return {
    path: targetPath,
    parent: targetPath === personal.path ? null : target.parentPath,
    home: personal.path,
    directories,
  }
}

/**
 * 在个人目录内新建工作目录（默认在个人根下）。
 *
 * @param ownerId 当前用户 ID
 * @param input 父目录路径（可选）与目录名
 * @returns 新建的目录名称与绝对路径
 * @throws {AppError} 名称非法 400，父目录不存在 404，目录已存在 409
 */
export async function createCloudDirectory(
  ownerId: string,
  input: { parentPath?: string; name: string },
): Promise<CloudDirectoryOption> {
  const personal = await ensurePersonalWorkspace(ownerId)
  let name: string
  try {
    name = normalizeDirectoryName(input.name)
  } catch {
    throw badRequest('目录名称不合法', 'WORKSPACE_NAME_INVALID')
  }
  const parentPath = resolveRequestedPath(personal.path, input.parentPath)
  const parent =
    parentPath === personal.path ? personal : await selectWorkspace(ownerId, parentPath)
  if (parent === undefined) {
    throw notFound('父目录不存在', 'FS_DIRECTORY_NOT_FOUND')
  }
  const path = joinCloudPath(parent.path, name)
  if (await selectWorkspace(ownerId, path)) {
    throw conflict('该目录已存在', 'WORKSPACE_PATH_TAKEN')
  }
  const rowId = randomUUID()
  try {
    await insertWorkspace({
      id: rowId,
      ownerId,
      name,
      path,
      parentPath: parent.path,
      kind: 'directory',
    })
  } catch {
    if (await selectWorkspace(ownerId, path)) {
      throw conflict('该目录已存在', 'WORKSPACE_PATH_TAKEN')
    }
    throw new Error('Failed to create workspace directory')
  }
  return { name, path }
}

/**
 * 校验云端路径位于个人根内且已存在。
 *
 * @param ownerId 当前用户 ID
 * @param requestedPath 待校验路径
 * @param allowedKinds 允许的目录种类；默认 personal 与 directory
 * @returns 规范化后的绝对路径
 * @throws {AppError} 越界 403，目录不存在 404
 */
export async function assertCloudWorkspaceDirectory(
  ownerId: string,
  requestedPath: string,
  allowedKinds: readonly CloudWorkspaceKind[] = ['personal', 'directory'],
): Promise<string> {
  const personalPath = personalRootPath(ownerId, cloudWorkspaceRoot())
  const normalized = normalizeCloudPath(requestedPath)
  if (normalized === null || !isPathInside(personalPath, normalized)) {
    throw forbidden('目录必须位于个人目录内', 'WORKSPACE_PATH_OUTSIDE_PERSONAL')
  }
  const row = await selectWorkspace(ownerId, normalized)
  if (row === undefined || !allowedKinds.includes(row.kind)) {
    throw notFound('目录不存在', 'WORKSPACE_DIRECTORY_NOT_FOUND')
  }
  return normalized
}

/**
 * 计算会话默认目录路径（不查询数据库）。
 *
 * @param ownerId 会话归属用户
 * @param sessionId 会话 ID
 */
export function sessionCloudWorkspacePath(ownerId: string, sessionId: string): string {
  return joinCloudPath(personalRootPath(ownerId, cloudWorkspaceRoot()), sessionId)
}

/**
 * 为新会话创建默认目录行并返回路径；目录行已存在时直接复用。
 *
 * @param ownerId 会话归属用户
 * @param sessionId 会话 ID
 * @returns 会话专属目录绝对路径
 */
export async function ensureSessionCloudWorkspace(
  ownerId: string,
  sessionId: string,
): Promise<string> {
  const personal = await ensurePersonalWorkspace(ownerId)
  const path = joinCloudPath(personal.path, sessionId)
  if (await selectWorkspace(ownerId, path)) return path
  try {
    await insertWorkspace({
      id: randomUUID(),
      ownerId,
      name: sessionId,
      path,
      parentPath: personal.path,
      kind: 'session',
    })
  } catch {
    if (!(await selectWorkspace(ownerId, path))) {
      throw new Error('Failed to ensure session workspace')
    }
  }
  return path
}

/**
 * 删除会话专属目录行；只清理与该会话同 ID 的托管目录，不影响用户工作目录。
 *
 * @param ownerId 会话归属用户
 * @param sessionId 会话 ID
 * @param workspaceDir 会话当前工作目录
 * @returns 删除了目录行时为 true
 */
export async function removeSessionCloudWorkspace(
  ownerId: string,
  sessionId: string,
  workspaceDir: string | null,
): Promise<boolean> {
  if (workspaceDir === null || workspaceDir === '') return false
  const expected = sessionCloudWorkspacePath(ownerId, sessionId)
  if (workspaceDir !== expected) return false
  const row = await selectWorkspace(ownerId, workspaceDir)
  if (row === undefined || row.kind !== 'session') return false
  await db
    .delete(holaWorkspaces)
    .where(
      and(
        eq(holaWorkspaces.ownerId, ownerId),
        eq(holaWorkspaces.path, workspaceDir),
        eq(holaWorkspaces.kind, 'session'),
      ),
    )
  return true
}
