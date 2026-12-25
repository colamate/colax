/**
 * @name probe.service.ts
 * @description 供应商类型，与 `hola_ai_providers.kind` 保持一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { aiProviders } from '@common/database/schema.js'

/** 供应商类型，与 `hola_ai_providers.kind` 保持一致。 */
export type ProviderKind = typeof aiProviders.$inferSelect.kind

/**
 * 供应商 kind 到 Harness 接线协议的映射。
 *
 * 与上游 `dsh-llm-pi-ai` 的 protocol 表对齐（`openai-completions` /
 * `anthropic-messages` 等，见其 `src/provider.ts` 的 `PROTOCOLS`）：
 * OpenAI 兼容网关（OpenRouter、硅基流动、Ollama、vLLM……）全部走
 * `openai-completions`；Anthropic 官方接口走原生 `anthropic-messages`，
 * 否则鉴权头与请求体都对不上。
 *
 * @param kind 供应商类型
 * @returns pi-ai 路由的 `api` 字段取值
 */
export function wireForKind(kind: ProviderKind): string {
  return kind === 'anthropic' ? 'anthropic-messages' : 'openai-completions'
}

/**
 * 构造模型列表探测地址，与上游 `dsh-llm-pi-ai/discovery.ts` 的
 * `listingUrl` 保持同构：OpenAI 兼容系直接拼 `/models`；Anthropic 系
 * 对 root 归一化（去尾斜杠、去一个尾随 `/v1`）后再拼 `/v1/models`。
 *
 * @param baseUrl 用户填写的网关地址
 * @param wire `wireForKind` 的返回值
 * @returns `GET` 该地址即可拉取模型列表
 */
export function listingUrl(baseUrl: string, wire: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  if (wire !== 'anthropic-messages') {
    return `${base}/models`
  }
  const root = base.endsWith('/v1') ? base.slice(0, -3) : base
  return `${root}/v1/models?limit=100`
}

const MAX_LISTING_BYTES = 256 * 1024

export interface EndpointProbe {
  reachable: boolean
  models: string[]
  error?: string
}

/**
 * 从模型列表响应体中提取模型 id。
 *
 * 接受标准 `data` 数组（`[{id}]`）与部分网关的富 `models` 映射
 *（`{id: {...}}`），与上游发现器的两种形状对齐；多余字段忽略，
 * 最多取 100 个。
 *
 * @param body 已解析的 JSON 体
 * @returns 去重后的模型 id 列表
 */
export function extractModelIds(body: unknown): string[] {
  const ids: string[] = []
  const push = (value: unknown): void => {
    if (typeof value === 'string' && value !== '' && !ids.includes(value)) {
      ids.push(value)
    }
  }
  if (typeof body === 'object' && body !== null) {
    const data = (body as { data?: unknown }).data
    if (Array.isArray(data)) {
      for (const entry of data) {
        push((entry as { id?: unknown } | null)?.id)
        if (ids.length >= 100) break
      }
    } else {
      const models = (body as { models?: unknown }).models
      if (typeof models === 'object' && models !== null && !Array.isArray(models)) {
        for (const [key, value] of Object.entries(models)) {
          // 与上游发现器一致：只有对象值才是模型条目，原始值属性忽略。
          if (typeof value === 'object' && value !== null) {
            push(key)
          }
          if (ids.length >= 100) break
        }
      }
    }
  }
  return ids
}

function probeHeaders(wire: string, apiKey: string): Record<string, string> {
  if (wire === 'anthropic-messages') {
    return { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
  }
  return { authorization: `Bearer ${apiKey}` }
}

/**
 * 探测第三方网关的连通性并拉取其模型列表。
 *
 * 只读探针：发一次 `GET` 列表请求，不创建会话、不消费 token、不落库；
 * 失败一律以 `reachable: false` 返回，由调用方展示，不抛错。
 * 密钥只在本次请求的请求头里出现，绝不写入返回体与日志。
 *
 * @param input 网关地址、密钥与接线协议
 * @returns 可达性、模型 id 列表（可达时可能为空）与失败原因
 */
export async function probeEndpoint(input: {
  baseUrl: string
  apiKey: string
  wire: string
  timeoutMs?: number
}): Promise<EndpointProbe> {
  let url: string
  try {
    url = listingUrl(input.baseUrl, input.wire)
    new URL(url)
  } catch {
    return { reachable: false, models: [], error: '网关地址不是合法 URL' }
  }
  const timeoutMs = input.timeoutMs ?? 10_000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref()
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json', ...probeHeaders(input.wire, input.apiKey) },
    })
    if (response.status === 401 || response.status === 403) {
      return { reachable: false, models: [], error: '密钥被拒绝（HTTP 401/403），请检查 API 密钥' }
    }
    if (!response.ok) {
      return {
        reachable: false,
        models: [],
        error: `网关返回 HTTP ${String(response.status)}，请检查地址与网关状态`,
      }
    }
    const declared = Number(response.headers.get('content-length') ?? Number.NaN)
    if (Number.isFinite(declared) && declared > MAX_LISTING_BYTES) {
      return { reachable: true, models: [], error: '模型列表过大，已跳过解析' }
    }
    const text = await response.text()
    if (text.length > MAX_LISTING_BYTES) {
      return { reachable: true, models: [], error: '模型列表过大，已跳过解析' }
    }
    let body: unknown = null
    try {
      body = JSON.parse(text) as unknown
    } catch {
      return { reachable: true, models: [], error: '网关返回的不是 JSON，无法解析模型列表' }
    }
    return { reachable: true, models: extractModelIds(body) }
  } catch (caught) {
    if (caught instanceof Error && caught.name === 'AbortError') {
      return {
        reachable: false,
        models: [],
        error: `连接超时（${String(timeoutMs)}ms），请检查地址与网络`,
      }
    }
    return {
      reachable: false,
      models: [],
      error: caught instanceof Error ? `无法连接网关：${caught.message}` : '无法连接网关',
    }
  } finally {
    clearTimeout(timer)
  }
}
