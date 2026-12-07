/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 模型供应商的 Request/Response 约束。 */

export interface ProviderItem {
  readonly id: string
  readonly kind: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  readonly label: string
  readonly baseUrl: string | null
  readonly model: string | null
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  readonly reasoning: boolean
  readonly priority: number
  readonly isDefault: boolean
  readonly enabled: boolean
  /** 接口只告知是否已保存密钥，永远不会返回密钥本身。 */
  readonly hasApiKey: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

/** 新建/更新供应商的请求体；`apiKey` 只写，留空表示保持原值。 */
export interface ProviderDraft {
  readonly kind: ProviderItem['kind']
  readonly label: string
  readonly baseUrl?: string | null
  readonly apiKey?: string | null
  readonly model?: string | null
  readonly contextWindow?: number | null
  readonly maxOutput?: number | null
  readonly reasoning?: boolean
  readonly priority?: number
  readonly isDefault?: boolean
  readonly enabled?: boolean
}
