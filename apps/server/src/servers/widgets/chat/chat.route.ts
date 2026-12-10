/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { env } from '../../common/libs/env.js'
import { resolveChatProvider } from '../openbot/providers/providers.service.js'
import { wireForKind, type ProviderKind } from '../openbot/providers/probe.service.js'
import type { SessionLike } from './chat.types.js'

/**
 * 单个聊天运行时使用的模型路由。
 * Hola 设置里的供应商优先；没有配置时回退到部署级 `OPENBOT_CHAT_*`。
 */
export interface ChatRoute {
  provider: string
  model: string
  baseUrl: string
  apiKeyEnv: string
  apiKey: string
  contextWindow: number
  maxOutput: number | null
  reasoning: boolean
  /** 供应商类型，决定写入 patch 的接线协议；变化时必须重启运行时。 */
  kind: ProviderKind
  /** 由 profile 自带路由时为 `undefined`，否则指向临时 patch 文件。 */
  patch?: string
}

/**
 * 解析本次运行时应使用的模型路由，必要时落地临时 patch 文件。
 *
 * @param ownerId 会话归属用户
 * @param home 该用户的 DSH_HOME
 * @param session 会话投影
 * @returns 已补齐 provider/model/密钥环境变量的路由
 * @sideEffect 非 deepseek-official 路由会写 `sdk-chat.patch.yml`
 */
export async function resolveChatRoute(
  ownerId: string,
  home: string,
  session: SessionLike,
): Promise<ChatRoute> {
  const configured = await resolveChatProvider(
    ownerId,
    session.providerKind === null
      ? undefined
      : (session.providerKind as 'openai' | 'anthropic' | 'deepseek' | 'custom'),
  ).catch(() => undefined)
  if (configured === undefined) {
    const fallback: ChatRoute = {
      provider: env.OPENBOT_CHAT_PROVIDER,
      model: env.OPENBOT_CHAT_MODEL,
      baseUrl: env.OPENBOT_CHAT_BASE_URL,
      apiKeyEnv: env.OPENBOT_CHAT_API_KEY_ENV,
      apiKey: process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? 'mock-key',
      contextWindow: 131_072,
      maxOutput: null,
      reasoning: false,
      kind: 'custom',
    }
    if (fallback.provider === 'deepseek-official') {
      return fallback
    }
    fallback.patch = await writeChatPatch(home, fallback, undefined, 'custom')
    return fallback
  }

  const provider = configured.provider
  const route: ChatRoute = {
    provider: 'colax-user',
    model: session.model ?? provider.model ?? env.OPENBOT_CHAT_MODEL,
    baseUrl:
      provider.baseUrl === null || provider.baseUrl === ''
        ? env.OPENBOT_CHAT_BASE_URL
        : provider.baseUrl,
    apiKeyEnv: 'COLAX_PROVIDER_KEY',
    apiKey: configured.apiKey ?? process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? 'mock-key',
    contextWindow: provider.contextWindow ?? 131_072,
    maxOutput: provider.maxOutput,
    reasoning: provider.reasoning,
    kind: provider.kind,
  }
  route.patch = await writeChatPatch(home, route, provider.label, provider.kind)
  return route
}

/**
 * 路由指纹；用于判断模型/供应商是否变化而需要重启运行时。
 *
 * @param route 模型路由
 * @returns 稳定的路由键
 */
export function chatRouteKey(route: ChatRoute): string {
  return `${route.provider}|${route.model}|${route.baseUrl}|${route.contextWindow}|${String(route.maxOutput)}|${String(route.reasoning)}|${wireForKind(route.kind)}`
}

async function writeChatPatch(
  home: string,
  route: ChatRoute,
  label = 'Hola Chat',
  kind: ProviderKind = 'custom',
): Promise<string> {
  const path = join(home, 'sdk-chat.patch.yml')
  const maxTokens =
    route.maxOutput === null ? '' : `\n            maxTokens: ${String(route.maxOutput)}`
  const reasoning = route.reasoning
    ? '{ off: null, low: "low", medium: "medium", high: "high" }'
    : 'false'
  const body = `- id: llm-pi-ai
  config:
    providers:
      ${route.provider}:
        displayName: ${JSON.stringify(label)}
        api: ${wireForKind(kind)}
        baseURL: ${JSON.stringify(route.baseUrl)}
        apiKeyEnv: ${route.apiKeyEnv}
        models:
          - id: ${JSON.stringify(route.model)}
            name: ${JSON.stringify(route.model)}
            contextWindow: ${String(route.contextWindow)}${maxTokens}
            reasoningEfforts: ${reasoning}
`
  await writeFile(path, body, 'utf8')
  return path
}
