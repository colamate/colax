/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { WorkspaceFile, WorkspaceListing } from '../interface/workspace'
import { request } from '../lib/client'

/** 会话工作区文件：右侧栏目录树与预览。 */
export const workspaceApi = {
  listWorkspace(sessionId: string, path?: string): Promise<WorkspaceListing> {
    const query = path === undefined ? '' : `?path=${encodeURIComponent(path)}`
    return request<WorkspaceListing>(
      `/sessions/${encodeURIComponent(sessionId)}/workspace${query}`,
      { method: 'GET' },
    )
  },

  readWorkspaceFile(sessionId: string, path: string): Promise<WorkspaceFile> {
    return request<WorkspaceFile>(
      `/sessions/${encodeURIComponent(sessionId)}/workspace/file?path=${encodeURIComponent(path)}`,
      { method: 'GET' },
    )
  },
}
