/**
 * @name providers.ts
 * @description 模型支持的输入类型；与 Server `ModelModalitySchema` 对齐。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 模型支持的输入类型；与 Server `ModelModalitySchema` 对齐。 */
export type ModelModality = 'text' | 'image' | 'video' | 'audio'

/** 供应商目录中的一个模型条目：含单模型容量覆盖、价格与推理档位回填。 */
export interface ProviderModelItem {
  readonly id: string
  readonly model: string
  readonly position: number
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  /** 输入价格（USD / 百万 tokens）；null 表示未设置。 */
  readonly inputPrice: number | null
  /** 输出价格（USD / 百万 tokens）；null 表示未设置。 */
  readonly outputPrice: number | null
  /** 是否允许会话选择该模型。 */
  readonly enabled: boolean
  /** 支持的输入类型；服务端保证至少包含 text。 */
  readonly modalities: readonly ModelModality[]
  readonly reasoningEfforts: readonly string[] | null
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
  /** 建档来源的厂商目录 id；手动填写为 null，只用于展示回填。 */
  readonly vendorId: string | null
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

/** 目录条目：字符串只带 id，对象可带单模型容量、价格、启停与输入类型。 */
export interface ProviderModelDraft {
  readonly model: string
  readonly contextWindow?: number | null
  readonly maxOutput?: number | null
  readonly inputPrice?: number | null
  readonly outputPrice?: number | null
  readonly enabled?: boolean
  readonly modalities?: readonly ModelModality[]
}

/** 厂商目录中的一个模型：请求 id + 上下文/输出 + 推理档位与公开报价。 */
export interface VendorModelEntry {
  readonly id: string
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  readonly reasoningEfforts: readonly string[] | null
  readonly inputPrice?: number
  readonly outputPrice?: number
}

/** 厂商预设：接线协议、默认端点、密钥环境变量名与旗舰模型。 */
export interface VendorEntry {
  readonly id: string
  readonly label: string
  readonly kind: ProviderItem['kind']
  readonly baseURL: string | null
  readonly keyEnvHint: string | null
  readonly models: readonly VendorModelEntry[]
  readonly hint: string
}

/** 新建/更新供应商的请求体；`apiKey` 只写：留空保持原值，`null` 清除。 */
export interface ProviderDraft {
  readonly kind: ProviderItem['kind']
  readonly label: string
  readonly baseUrl?: string | null
  readonly apiKey?: string | null
  readonly apiKeyEnv?: string | null
  readonly compat?: Record<string, unknown> | null
  readonly vendorId?: string | null
  readonly model?: string | null
  /** 整单替换模型目录；缺省时服务端用默认模型种子。 */
  readonly models?: readonly (string | ProviderModelDraft)[]
  readonly contextWindow?: number | null
  readonly maxOutput?: number | null
  readonly reasoning?: boolean
  readonly priority?: number
  readonly isDefault?: boolean
  readonly enabled?: boolean
}
