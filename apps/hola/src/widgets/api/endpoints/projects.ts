/**
 * @name projects.ts
 * @description 项目接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProjectDraft, ProjectItem, ProjectPatch } from '@widget/api/interface/projects'
import { request } from '@widget/api/lib/client'

/** 项目接口。 */
export const projectsApi = {
  listProjects(): Promise<{ projects: ProjectItem[] }> {
    return request<{ projects: ProjectItem[] }>('/openbot/projects', { method: 'GET' })
  },

  createProject(input: ProjectDraft): Promise<{ project: ProjectItem }> {
    return request<{ project: ProjectItem }>('/openbot/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateProject(id: string, patch: ProjectPatch): Promise<{ project: ProjectItem }> {
    return request<{ project: ProjectItem }>(`/openbot/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteProject(id: string): Promise<void> {
    return request<void>(`/openbot/projects/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
