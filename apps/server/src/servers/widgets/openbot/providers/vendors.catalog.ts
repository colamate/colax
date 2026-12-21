/**
 * @name vendors.catalog.ts
 * @description 厂商目录：建供应商时的预设来源。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProviderKind } from '@widget/openbot/providers/probe.service.js'

/**
 * 厂商目录：建供应商时的预设来源。
 *
 * 口径来源：厂商-模型映射见 ai-sdk.dev/providers（能力位以其为准），
 * 上下文/输出上限见 models.dev（只收录解析无歧义的值，拿不准的记 null，
 * 由供应商级默认值或探测结果补齐，绝不编造数字）。
 * 目录是建档模板而非实时数据库，不做自动同步，随版本更新。
 */

/** 目录中的一个模型条目：请求 id + 展示用容量 + 可选推理档位。 */
export interface VendorModelEntry {
  readonly id: string
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  /** 可选的推理档位；null 表示未知或由网关默认决定 */
  readonly reasoningEfforts: readonly string[] | null
  /** 输入价格（USD / 百万 tokens）；undefined 表示目录未收录 */
  readonly inputPrice?: number
  /** 输出价格（USD / 百万 tokens）；undefined 表示目录未收录 */
  readonly outputPrice?: number
}

/** 一个厂商预设：接线、默认端点、密钥环境变量名与旗舰模型。 */
export interface VendorEntry {
  readonly id: string
  readonly label: string
  readonly kind: ProviderKind
  readonly baseURL: string | null
  /** 留空用环境认证时的变量名；null 表示无约定 */
  readonly keyEnvHint: string | null
  readonly models: readonly VendorModelEntry[]
  readonly hint: string
}

const BASE_VENDORS: readonly VendorEntry[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    baseURL: 'https://api.openai.com/v1',
    keyEnvHint: 'OPENAI_API_KEY',
    models: [
      { id: 'gpt-4o', contextWindow: 131072, maxOutput: 16384, reasoningEfforts: null },
      { id: 'gpt-4o-mini', contextWindow: 131072, maxOutput: 16384, reasoningEfforts: null },
      {
        id: 'gpt-5.5',
        contextWindow: 400000,
        maxOutput: 128000,
        reasoningEfforts: ['low', 'medium', 'high'],
      },
    ],
    hint: '官方接口，密钥以 sk- 开头',
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    kind: 'anthropic',
    baseURL: 'https://api.anthropic.com/v1',
    keyEnvHint: 'ANTHROPIC_API_KEY',
    models: [
      {
        id: 'claude-sonnet-4-5',
        contextWindow: 200000,
        maxOutput: null,
        reasoningEfforts: ['low', 'medium', 'high'],
      },
      {
        id: 'claude-opus-4-1',
        contextWindow: 200000,
        maxOutput: null,
        reasoningEfforts: ['low', 'medium', 'high'],
      },
      {
        id: 'claude-haiku-4-5',
        contextWindow: 200000,
        maxOutput: null,
        reasoningEfforts: ['low', 'medium', 'high'],
      },
    ],
    hint: '走原生 Messages 协议直连官方；中转站请用 OpenAI 兼容类型',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    kind: 'deepseek',
    baseURL: 'https://api.deepseek.com/v1',
    keyEnvHint: 'DEEPSEEK_API_KEY',
    models: [
      { id: 'deepseek-chat', contextWindow: 131072, maxOutput: null, reasoningEfforts: null },
      { id: 'deepseek-reasoner', contextWindow: 131072, maxOutput: null, reasoningEfforts: null },
    ],
    hint: '官方 api.deepseek.com；reasoner 常开思考，无需选档',
  },
  {
    id: 'google',
    label: 'Google Gemini',
    kind: 'custom',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    keyEnvHint: 'GEMINI_API_KEY',
    models: [
      { id: 'gemini-2.5-flash', contextWindow: 1048576, maxOutput: null, reasoningEfforts: null },
      { id: 'gemini-2.5-pro', contextWindow: 1048576, maxOutput: null, reasoningEfforts: null },
    ],
    hint: '走 OpenAI 兼容端点接入',
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    kind: 'custom',
    baseURL: 'https://api.x.ai/v1',
    keyEnvHint: 'XAI_API_KEY',
    models: [
      { id: 'grok-4.1', contextWindow: 2000000, maxOutput: 30000, reasoningEfforts: null },
      {
        id: 'grok-4.1-fast',
        contextWindow: 2000000,
        maxOutput: 30000,
        reasoningEfforts: null,
      },
    ],
    hint: '走 OpenAI 兼容接口',
  },
  {
    id: 'moonshotai',
    label: 'Moonshot AI 月之暗面',
    kind: 'custom',
    baseURL: 'https://api.moonshot.cn/v1',
    keyEnvHint: 'MOONSHOT_API_KEY',
    models: [
      { id: 'kimi-k2.6', contextWindow: 262144, maxOutput: null, reasoningEfforts: null },
      { id: 'kimi-k2.5', contextWindow: 262144, maxOutput: null, reasoningEfforts: null },
      { id: 'kimi-k2-thinking', contextWindow: 262144, maxOutput: null, reasoningEfforts: null },
    ],
    hint: '国内平台地址；Kimi K2 系列 256K 上下文',
  },
  {
    id: 'zhipuai',
    label: 'ZhipuAI 智谱',
    kind: 'custom',
    baseURL: 'https://open.bigmodel.cn/api/paas/v4/',
    keyEnvHint: 'ZHIPUAI_API_KEY',
    models: [
      { id: 'glm-4.5', contextWindow: 131072, maxOutput: null, reasoningEfforts: null },
      { id: 'glm-4.5-air', contextWindow: 131072, maxOutput: null, reasoningEfforts: null },
      { id: 'glm-4.5-flash', contextWindow: 131072, maxOutput: null, reasoningEfforts: null },
    ],
    hint: '走 OpenAI 兼容接口',
  },
  {
    id: 'alibaba',
    label: 'Alibaba 通义千问',
    kind: 'custom',
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    keyEnvHint: 'DASHSCOPE_API_KEY',
    models: [
      { id: 'qwen3-max', contextWindow: 262144, maxOutput: null, reasoningEfforts: null },
      { id: 'qwen3-plus', contextWindow: 1000000, maxOutput: null, reasoningEfforts: null },
      { id: 'qwen3-flash', contextWindow: 1000000, maxOutput: null, reasoningEfforts: null },
    ],
    hint: '兼容模式端点；模型名以平台实际发布为准，可探测校准',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    kind: 'custom',
    baseURL: 'https://api.mistral.ai/v1',
    keyEnvHint: 'MISTRAL_API_KEY',
    models: [
      {
        id: 'mistral-large-latest',
        contextWindow: 131072,
        maxOutput: null,
        reasoningEfforts: null,
      },
      { id: 'mistral-small-latest', contextWindow: null, maxOutput: null, reasoningEfforts: null },
    ],
    hint: '走 OpenAI 兼容接口；不确定的容量留空，探测后以网关为准',
  },
  {
    id: 'groq',
    label: 'Groq',
    kind: 'custom',
    baseURL: 'https://api.groq.com/openai/v1',
    keyEnvHint: 'GROQ_API_KEY',
    models: [
      {
        id: 'llama-3.3-70b-versatile',
        contextWindow: 131072,
        maxOutput: null,
        reasoningEfforts: null,
      },
      {
        id: 'deepseek-r1-distill-llama-70b',
        contextWindow: 131072,
        maxOutput: null,
        reasoningEfforts: null,
      },
    ],
    hint: '走 OpenAI 兼容接口；第三方模型以网关实际为准',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    kind: 'custom',
    baseURL: 'https://openrouter.ai/api/v1',
    keyEnvHint: 'OPENROUTER_API_KEY',
    models: [],
    hint: '聚合网关：模型填 `厂商/模型` 格式（如 openai/gpt-4o），建议探测拉取',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow 硅基流动',
    kind: 'custom',
    baseURL: 'https://api.siliconflow.cn/v1',
    keyEnvHint: 'SILICONFLOW_API_KEY',
    models: [],
    hint: '聚合网关：模型名以平台为准，建议探测拉取',
  },
  {
    id: 'ollama',
    label: 'Ollama 本地',
    kind: 'custom',
    baseURL: 'http://localhost:11434/v1',
    keyEnvHint: null,
    models: [],
    hint: '本地模型：先 `ollama pull`，密钥可留空（占位即可）',
  },
  {
    id: 'custom',
    label: '自定义网关',
    kind: 'custom',
    baseURL: null,
    keyEnvHint: null,
    models: [],
    hint: '自建网关/vLLM/其他中转：手动填写 OpenAI 兼容地址',
  },
]

/**
 * 目录模型的公开报价（USD / 百万 tokens），来源 models.dev。
 * 只收录能按“厂商 + 模型 id”精确匹配的条目；不参与路由，仅用于模型管理展示。
 */
const VENDOR_PRICES: Readonly<Record<string, { input: number; output: number }>> = {
  'openai/gpt-4o': { input: 2.5, output: 10 },
  'openai/gpt-4o-mini': { input: 0.15, output: 0.6 },
  'openai/gpt-5.5': { input: 5, output: 30 },
  'anthropic/claude-haiku-4-5': { input: 1, output: 5 },
  'deepseek/deepseek-chat': { input: 0.32, output: 0.89 },
  'google/gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'google/gemini-2.5-pro': { input: 0.75, output: 3.75 },
  'moonshotai/kimi-k2.6': { input: 0.95, output: 4 },
  'moonshotai/kimi-k2.5': { input: 0.5, output: 2.5 },
  'zhipuai/glm-4.5': { input: 0.6, output: 2.2 },
  'zhipuai/glm-4.5-air': { input: 0.12, output: 0.9 },
  'zhipuai/glm-4.5-flash': { input: 0, output: 0 },
  'mistral/mistral-large-latest': { input: 0.7, output: 2.1 },
  'mistral/mistral-small-latest': { input: 0.15, output: 0.6 },
  'groq/llama-3.3-70b-versatile': { input: 0.59, output: 0.79 },
}

/**
 * 把静态报价合并进目录模型；目录自身仍只维护能力位与容量。
 * 引用同一对象的列表与详情因此拿到一致的价格。
 */
const VENDORS: readonly VendorEntry[] = BASE_VENDORS.map((vendor) => ({
  ...vendor,
  models: vendor.models.map((model) => {
    const price = VENDOR_PRICES[`${vendor.id}/${model.id}`]
    return price === undefined
      ? model
      : { ...model, inputPrice: price.input, outputPrice: price.output }
  }),
}))

/**
 * 列出全部厂商预设（静态只读，可直接序列化返回）。
 *
 * @returns 厂商目录
 */
export function listVendors(): VendorEntry[] {
  return [...VENDORS]
}

/**
 * 按 id 取厂商预设。
 *
 * @param id 厂商 id（如 `moonshotai`）
 * @returns 匹配项，未知 id 返回 undefined
 */
export function getVendor(id: string): VendorEntry | undefined {
  return VENDORS.find((item) => item.id === id)
}
