/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 供应商目录中的一个模型条目。 */
export interface ProviderModelItem {
  readonly id: string
  readonly model: string
  readonly position: number
}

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
  /** 无存储密钥时从该服务端环境变量读密钥；null 表示不使用环境后备。 */
  readonly apiKeyEnv: string | null
  /** 路由级接线兼容开关；null 表示未配置。 */
  readonly compat: Record<string, unknown> | null
  /** 模型目录（`position` 排序），默认模型恒在首位。 */
  readonly models: readonly ProviderModelItem[]
  readonly priority: number
  readonly isDefault: boolean
  readonly enabled: boolean
  /** 接口只告知是否已保存密钥，永远不会返回密钥本身。 */
  readonly hasApiKey: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

/** 供应商类型元数据：展示名、接线协议、默认值与新手提示。 */
export interface ProviderKindMeta {
  readonly kind: ProviderItem['kind']
  readonly label: string
  readonly wire: string
  readonly defaultBaseUrl: string | null
  readonly defaultModel: string | null
  readonly hint: string
}

/** 连通性测试结果：只读探针，不落库、不消费 token。 */
export interface ProviderTestResult {
  readonly reachable: boolean
  readonly models: readonly string[]
  readonly error?: string
}

/** 连通性测试入参：显式连接参数，或指向已存供应商免填密钥。 */
export interface ProviderTestDraft {
  readonly kind?: ProviderItem['kind']
  readonly baseUrl?: string | null
  readonly apiKey?: string | null
  readonly providerId?: string | null
}

/** 新建/更新供应商的请求体；`apiKey` 只写：留空保持原值，`null` 清除。 */
export interface ProviderDraft {
  readonly kind: ProviderItem['kind']
  readonly label: string
  readonly baseUrl?: string | null
  readonly apiKey?: string | null
  readonly apiKeyEnv?: string | null
  readonly compat?: Record<string, unknown> | null
  readonly model?: string | null
  /** 整单替换模型目录；缺省时服务端用默认模型种子。 */
  readonly models?: readonly string[]
  readonly contextWindow?: number | null
  readonly maxOutput?: number | null
  readonly reasoning?: boolean
  readonly priority?: number
  readonly isDefault?: boolean
  readonly enabled?: boolean
}
