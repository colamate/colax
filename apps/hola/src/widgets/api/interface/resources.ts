/**
 * @name resources.ts
 * @description 资源域的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 资源域的 Request/Response 约束。 */

export interface ResourceItem {
  readonly id: string
  readonly name: string
  readonly kind: 'file' | 'link' | 'note'
  readonly location: string
  readonly description: string | null
  readonly projectId: string | null
  readonly updatedAt: string
}

export interface ResourcesQuery {
  readonly kind?: ResourceItem['kind']
  readonly projectId?: string
}

export interface ResourceDraft {
  readonly name: string
  readonly kind?: ResourceItem['kind']
  readonly location: string
  readonly description?: string
  readonly projectId?: string | null
}

export interface ResourcePatch {
  readonly name?: string
  readonly kind?: ResourceItem['kind']
  readonly location?: string
  readonly description?: string | null
  readonly projectId?: string | null
}
