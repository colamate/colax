/**
 * @name projects.ts
 * @description 项目域的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 项目域的 Request/Response 约束。 */

export interface ProjectItem {
  readonly id: string
  readonly name: string
  readonly path: string
  readonly description: string | null
  readonly status: 'active' | 'archived'
  readonly createdAt: string
  readonly updatedAt: string
}

export interface ProjectDraft {
  readonly name: string
  readonly path: string
  readonly description?: string
  readonly status?: 'active' | 'archived'
}

export interface ProjectPatch {
  readonly name?: string
  readonly path?: string
  readonly description?: string | null
  readonly status?: 'active' | 'archived'
}
