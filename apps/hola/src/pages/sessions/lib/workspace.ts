/**
 * @name workspace.ts
 * @description 会话目录辅助：判断托管目录，并在切换工作区时解析同步的工作目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProjectItem } from '@widget/api/interface/projects'

/** 会话配置弹窗中表示“默认工作区”的选项值。 */
export const NO_PROJECT_VALUE = '__none'

/** 云端会话默认目录：`/workspaces/<ownerId>/<sessionId>`，末段为 UUID。 */
const CLOUD_SESSION_WORKSPACE = /^\/workspaces\/[^/]+\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** 托管会话目录标记：命中则视为服务端托管，不展示原始绝对路径。 */
export function isManagedWorkspace(path: string | null): boolean {
  if (path === null) return false
  const trimmed = path.replace(/\/+$/, '')
  return trimmed.includes('/.dsh/workspaces/') || CLOUD_SESSION_WORKSPACE.test(trimmed)
}

/** 切换工作区选择时，工作目录输入框应同步显示的目录；默认工作区返回空串。 */
export function workspaceDirForProject(
  projectId: string,
  projects: readonly Pick<ProjectItem, 'id' | 'path'>[],
): string {
  if (projectId === NO_PROJECT_VALUE) return ''
  return projects.find((project) => project.id === projectId)?.path ?? ''
}

/**
 * 解析会话配置保存时提交的工作目录。
 * 手动填写优先；留空时跟随所选工作区，默认工作区提交 null 交给服务端分配托管目录。
 */
export function resolveSessionWorkspaceDir(
  draft: string,
  projectId: string,
  projects: readonly Pick<ProjectItem, 'id' | 'path'>[],
): string | null {
  const trimmed = draft.trim()
  if (trimmed !== '') return trimmed
  const projectPath = workspaceDirForProject(projectId, projects)
  return projectPath === '' ? null : projectPath
}
