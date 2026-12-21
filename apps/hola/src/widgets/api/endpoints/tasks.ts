/**
 * @name tasks.ts
 * @description 任务接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { TaskDraft, TaskItem, TaskPatch, TasksQuery } from '@widget/api/interface/tasks'
import { request } from '@widget/api/lib/client'

/** 任务接口。 */
export const tasksApi = {
  listTasks(query: TasksQuery = {}): Promise<{ tasks: TaskItem[] }> {
    const params = new URLSearchParams()
    if (query.status !== undefined) params.set('status', query.status)
    if (query.projectId !== undefined) params.set('projectId', query.projectId)
    const suffix = params.size === 0 ? '' : `?${params.toString()}`
    return request<{ tasks: TaskItem[] }>(`/openbot/tasks${suffix}`, { method: 'GET' })
  },

  createTask(input: TaskDraft): Promise<{ task: TaskItem }> {
    return request<{ task: TaskItem }>('/openbot/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateTask(id: string, patch: TaskPatch): Promise<{ task: TaskItem }> {
    return request<{ task: TaskItem }>(`/openbot/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteTask(id: string): Promise<void> {
    return request<void>(`/openbot/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
