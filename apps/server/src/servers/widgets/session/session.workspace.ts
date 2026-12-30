/**
 * @name session.workspace.ts
 * @description 托管工作区位于仓库树之外，删除时只允许清理本模块创建的这一层目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdir, realpath, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { env } from '@common/libs/env.js'
import { repoRoot } from '@widget/host/host.service.js'
import {
  ensureSessionCloudWorkspace,
  removeSessionCloudWorkspace,
} from '@widget/workspace/cloud-workspace.service.js'
import { normalizeCloudWorkspaceRoot } from '@widget/workspace/cloud-workspace.path.js'

/**
 * 托管工作区位于仓库树之外，删除时只允许清理本模块创建的这一层目录。
 * 这样即使用户把会话指向自己的项目目录，也不会在删除会话时误删项目文件。
 */
export function sessionWorkspaceRoot(): string {
  if (env.STORAGE_DRIVER === 'd1') {
    // Workers 没有持久磁盘：工作区目录记录在 hola_workspaces 表中，文件能力在边缘不可用。
    return normalizeCloudWorkspaceRoot(env.HOLA_SESSION_WORKSPACE_ROOT)
  }
  return env.HOLA_SESSION_WORKSPACE_ROOT !== ''
    ? env.HOLA_SESSION_WORKSPACE_ROOT
    : join(repoRoot(), '.dsh', 'workspaces')
}

export function sessionWorkspaceDir(ownerId: string, sessionId: string): string {
  return join(sessionWorkspaceRoot(), ownerId, sessionId)
}

/** 为新会话创建并返回托管目录；调用方负责处理磁盘只读等异常。 */
export async function ensureSessionWorkspace(ownerId: string, sessionId: string): Promise<string> {
  if (env.STORAGE_DRIVER === 'd1') {
    return ensureSessionCloudWorkspace(ownerId, sessionId)
  }
  const dir = sessionWorkspaceDir(ownerId, sessionId)
  await mkdir(dir, { recursive: true })
  return dir
}

/**
 * 删除会话的托管目录。
 * 只有 `workspaceDir` 的 realpath 与会话专属目录完全一致时才执行删除，
 * 避免路径穿越或用户项目目录被误删。
 *
 * @returns 实际删除时为 `true`；目录不存在或不是托管目录时为 `false`
 */
export async function removeSessionWorkspace(
  ownerId: string,
  sessionId: string,
  workspaceDir: string | null,
): Promise<boolean> {
  if (env.STORAGE_DRIVER === 'd1') {
    return removeSessionCloudWorkspace(ownerId, sessionId, workspaceDir)
  }
  if (workspaceDir === null || workspaceDir === '') {
    return false
  }
  const managed = await realpath(resolve(sessionWorkspaceDir(ownerId, sessionId))).catch(
    () => undefined,
  )
  const target = await realpath(resolve(workspaceDir)).catch(() => undefined)
  if (managed === undefined || target === undefined || managed !== target) {
    return false
  }
  await rm(target, { recursive: true, force: true })
  return true
}
