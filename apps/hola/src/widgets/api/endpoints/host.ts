/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { request } from '../lib/client'

/** 每用户 Harness Host 接口。 */
export const hostApi = {
  ensureHost(workspaceDir?: string | null): Promise<{ host: { url: string } }> {
    return request<{ host: { url: string } }>('/hosts/ensure', {
      method: 'POST',
      body: JSON.stringify({ workspaceDir: workspaceDir ?? undefined }),
    })
  },
}
