/**
 * @name fs.service.ts
 * @description 本机目录选择器后端：列举可读目录与父级路径，供工作区配置选择文件夹。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdir, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'

import { badRequest, conflict, forbidden, notFound } from '@common/libs/app-error.js'
import { normalizeDirectoryName } from '@widget/workspace/cloud-workspace.path.js'

/** 目录选择器中的一个子目录。 */
export interface DirectoryOption {
  readonly name: string
  readonly path: string
}

/** 一次目录列举结果。 */
export interface DirectoryListing {
  /** 当前目录的绝对路径。 */
  readonly path: string
  /** 上一级目录；已是根目录时为 null。 */
  readonly parent: string | null
  /** 服务端用户主目录，供选择器一键回到主目录。 */
  readonly home: string
  /** 当前目录下的可见子目录，按名称排序。 */
  readonly directories: readonly DirectoryOption[]
}

const MAX_DIRECTORIES = 500

function expandHome(value: string): string {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return join(homedir(), value.slice(2))
  }
  return value
}

/**
 * 列举指定目录下的子目录；未传路径时默认返回用户主目录。
 *
 * @param requested 绝对目录路径，支持 `~`；省略时使用用户主目录
 * @returns 当前目录、父目录、主目录与可见子目录列表
 * @throws {AppError} 路径不是绝对路径、不存在、不是目录或不可读时抛出稳定错误码
 */
export async function listDirectories(requested?: string): Promise<DirectoryListing> {
  const home = homedir()
  const rawPath = requested === undefined ? '' : requested.trim()
  const candidate = rawPath === '' ? home : expandHome(rawPath)
  if (!isAbsolute(candidate)) {
    throw badRequest('目录必须为绝对路径', 'FS_PATH_NOT_ABSOLUTE')
  }

  let target: string
  try {
    target = await realpath(candidate)
  } catch {
    throw notFound('目录不存在', 'FS_DIRECTORY_NOT_FOUND')
  }

  const info = await stat(target).catch(() => null)
  if (info === null || !info.isDirectory()) {
    throw badRequest('该路径不是目录', 'FS_NOT_DIRECTORY')
  }

  let entries
  try {
    entries = await readdir(target, { withFileTypes: true })
  } catch {
    throw forbidden('没有权限读取该目录', 'FS_DIRECTORY_FORBIDDEN')
  }

  const directories = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => ({ name: entry.name, path: join(target, entry.name) }))
    .sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'))
    .slice(0, MAX_DIRECTORIES)
  const parentPath = dirname(target)

  return {
    path: target,
    parent: parentPath === target ? null : parentPath,
    home,
    directories,
  }
}

/**
 * 在本地文件系统指定父目录下新建一个子目录，供目录选择器创建新工作目录。
 *
 * @param parentPath 父目录绝对路径；省略时使用用户主目录
 * @param rawName 新目录名称
 * @returns 新建目录的名称与绝对路径
 * @throws {AppError} 名称非法 400、父目录不存在 404、已存在 409、无权限 403
 */
export async function createDirectory(
  parentPath: string | undefined,
  rawName: string,
): Promise<DirectoryOption> {
  let name: string
  try {
    name = normalizeDirectoryName(rawName)
  } catch {
    throw badRequest('目录名称不合法', 'WORKSPACE_NAME_INVALID')
  }
  const home = homedir()
  const rawParent = parentPath === undefined ? '' : parentPath.trim()
  const candidate = rawParent === '' ? home : expandHome(rawParent)
  if (!isAbsolute(candidate)) {
    throw badRequest('目录必须为绝对路径', 'FS_PATH_NOT_ABSOLUTE')
  }
  let parent: string
  try {
    parent = await realpath(candidate)
  } catch {
    throw notFound('父目录不存在', 'FS_DIRECTORY_NOT_FOUND')
  }
  const info = await stat(parent).catch(() => null)
  if (info === null || !info.isDirectory()) {
    throw badRequest('该路径不是目录', 'FS_NOT_DIRECTORY')
  }
  const target = join(parent, name)
  try {
    await mkdir(target)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'EEXIST') {
      throw conflict('该目录已存在', 'WORKSPACE_PATH_TAKEN')
    }
    if (code === 'EACCES' || code === 'EPERM') {
      throw forbidden('没有权限在该目录下创建文件夹', 'FS_DIRECTORY_FORBIDDEN')
    }
    throw error
  }
  return { name, path: target }
}
