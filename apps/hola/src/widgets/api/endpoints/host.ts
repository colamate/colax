/**
 * @name host.ts
 * @description 每用户 Harness Host 接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { request } from '@widget/api/lib/client'

/** 每用户 Harness Host 接口。 */
export const hostApi = {
  ensureHost(workspaceDir?: string | null): Promise<{ host: { url: string } }> {
    return request<{ host: { url: string } }>('/hosts/ensure', {
      method: 'POST',
      body: JSON.stringify({ workspaceDir: workspaceDir ?? undefined }),
    })
  },
}
