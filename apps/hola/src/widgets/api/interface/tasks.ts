/**
 * @name tasks.ts
 * @description 任务域的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 任务域的 Request/Response 约束。 */

export interface TaskItem {
  readonly id: string
  readonly title: string
  readonly description: string | null
  readonly projectId: string | null
  readonly assigneeAgentId: string | null
  readonly status: 'todo' | 'doing' | 'done' | 'blocked'
  readonly priority: 'low' | 'medium' | 'high'
  readonly dueAt: string | null
  readonly updatedAt: string
}

export interface TasksQuery {
  readonly status?: TaskItem['status']
  readonly projectId?: string
}

export interface TaskDraft {
  readonly title: string
  readonly description?: string
  readonly projectId?: string | null
  readonly assigneeAgentId?: string | null
  readonly status?: TaskItem['status']
  readonly priority?: TaskItem['priority']
  readonly dueAt?: string | null
}

export interface TaskPatch {
  readonly title?: string
  readonly description?: string | null
  readonly projectId?: string | null
  readonly assigneeAgentId?: string | null
  readonly status?: TaskItem['status']
  readonly priority?: TaskItem['priority']
  readonly dueAt?: string | null
}
