/**
 * @name workspace.ts
 * @description 会话工作区文件：右侧栏目录树与预览。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  WorkspaceFile,
  WorkspaceListing,
  WorkspaceSearchResult,
  WorkspaceTerminalInput,
  WorkspaceTerminalResult,
} from '@widget/api/interface/workspace'
import { request, requestBlob } from '@widget/api/lib/client'

/** 会话工作区文件：右侧栏目录树与预览。 */
export const workspaceApi = {
  listWorkspace(sessionId: string, path?: string): Promise<WorkspaceListing> {
    const query = path === undefined ? '' : `?path=${encodeURIComponent(path)}`
    return request<WorkspaceListing>(
      `/sessions/${encodeURIComponent(sessionId)}/workspace${query}`,
      { method: 'GET' },
    )
  },

  searchWorkspace(sessionId: string, query: string): Promise<WorkspaceSearchResult> {
    return request<WorkspaceSearchResult>(
      `/sessions/${encodeURIComponent(sessionId)}/workspace/search?q=${encodeURIComponent(query)}`,
      { method: 'GET' },
    )
  },

  fetchWorkspaceRaw(sessionId: string, path: string): Promise<Blob> {
    return requestBlob(
      `/sessions/${encodeURIComponent(sessionId)}/workspace/raw?path=${encodeURIComponent(path)}`,
    )
  },

  readWorkspaceFile(sessionId: string, path: string): Promise<WorkspaceFile> {
    return request<WorkspaceFile>(
      `/sessions/${encodeURIComponent(sessionId)}/workspace/file?path=${encodeURIComponent(path)}`,
      { method: 'GET' },
    )
  },

  runWorkspaceTerminal(
    sessionId: string,
    input: WorkspaceTerminalInput,
  ): Promise<WorkspaceTerminalResult> {
    return request<WorkspaceTerminalResult>(
      `/sessions/${encodeURIComponent(sessionId)}/workspace/terminal`,
      { method: 'POST', body: JSON.stringify(input) },
    )
  },
}
