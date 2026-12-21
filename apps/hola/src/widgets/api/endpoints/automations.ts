/**
 * @name automations.ts
 * @description 自动化任务接口：CRUD、暂停/恢复与手动触发。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  AutomationDraft,
  AutomationItem,
  AutomationPatch,
  AutomationRunItem,
} from '@widget/api/interface/automations'
import { request } from '@widget/api/lib/client'

/** 自动化任务接口：CRUD、暂停/恢复与手动触发。 */
export const automationsApi = {
  listAutomations(): Promise<{ automations: AutomationItem[] }> {
    return request<{ automations: AutomationItem[] }>('/openbot/automations', { method: 'GET' })
  },

  createAutomation(input: AutomationDraft): Promise<{ automation: AutomationItem }> {
    return request<{ automation: AutomationItem }>('/openbot/automations', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateAutomation(id: string, patch: AutomationPatch): Promise<{ automation: AutomationItem }> {
    return request<{ automation: AutomationItem }>(
      `/openbot/automations/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    )
  },

  deleteAutomation(id: string): Promise<void> {
    return request<void>(`/openbot/automations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  runAutomation(id: string): Promise<{ automation: AutomationItem; run: AutomationRunItem }> {
    return request<{ automation: AutomationItem; run: AutomationRunItem }>(
      `/openbot/automations/${encodeURIComponent(id)}/run`,
      { method: 'POST' },
    )
  },
}
