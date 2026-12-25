/**
 * @name chat.route.ts
 * @description 单个聊天运行时使用的模型路由。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { env } from '@common/libs/env.js'
import { resolveChatProvider } from '@widget/openbot/providers/providers.service.js'
import { wireForKind, type ProviderKind } from '@widget/openbot/providers/probe.service.js'
import { repoRoot } from '@widget/host/host.service.js'
import type { SessionLike } from '@widget/chat/chat.types.js'

/**
 * 单个聊天运行时使用的模型路由。
 * Hola 设置里的供应商优先；没有配置时回退到部署级 `OPENBOT_CHAT_*`。
 */
export interface ChatRouteModel {
  id: string
  contextWindow: number | null
  maxOutput: number | null
}

export interface ChatRoute {
  provider: string
  model: string
  /** 该路由声明的完整模型目录；会话 model 不在其中时自动追加，避免误报。 */
  models: readonly ChatRouteModel[]
  baseUrl: string
  apiKeyEnv: string
  apiKey: string
  /** 路由级接线兼容开关；为空时不写 `compat` 段。 */
  compat: Record<string, unknown> | null
  contextWindow: number
  maxOutput: number | null
  reasoning: boolean
  /** 会话级推理等级；null 表示交给模型默认值。 */
  reasoningEffort: string | null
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
      models: [],
      baseUrl: env.OPENBOT_CHAT_BASE_URL,
      apiKeyEnv: env.OPENBOT_CHAT_API_KEY_ENV,
      apiKey: process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? '',
      compat: null,
      contextWindow: 131_072,
      maxOutput: null,
      reasoning: false,
      reasoningEffort: session.reasoningEffort,
      kind: 'custom',
    }
    if (fallback.provider === 'deepseek-official') {
      return attachBridgePatch(home, fallback)
    }
    fallback.patch = await writeChatPatch(home, fallback, undefined, 'custom')
    return fallback
  }

  const provider = configured.provider
  const selected = session.model ?? provider.model ?? env.OPENBOT_CHAT_MODEL
  const selectedEntry = provider.models.find((item) => item.model === selected)
  const directory = provider.models
    .filter((item) => item.enabled)
    .map((item) => ({
      id: item.model,
      contextWindow: item.contextWindow,
      maxOutput: item.maxOutput,
    }))
  if (!directory.some((item) => item.id === selected)) {
    directory.push({
      id: selected,
      contextWindow: selectedEntry?.contextWindow ?? null,
      maxOutput: selectedEntry?.maxOutput ?? null,
    })
  }
  // 会话级参数优先：它们覆盖模型目录与供应商默认值，并写入 patch 的对应条目。
  const contextWindow =
    session.contextWindow ?? selectedEntry?.contextWindow ?? provider.contextWindow ?? 131_072
  const maxOutput = session.maxOutput ?? selectedEntry?.maxOutput ?? provider.maxOutput
  if (session.contextWindow !== null || session.maxOutput !== null) {
    const target = directory.find((item) => item.id === selected)
    if (target !== undefined) {
      target.contextWindow = session.contextWindow ?? target.contextWindow
      target.maxOutput = session.maxOutput ?? target.maxOutput
    }
  }
  const route: ChatRoute = {
    provider: 'colax-user',
    model: selected,
    models: directory,
    baseUrl:
      provider.baseUrl === null || provider.baseUrl === ''
        ? env.OPENBOT_CHAT_BASE_URL
        : provider.baseUrl,
    // 有存储密钥时经固定中转变量注入；用环境变量后备时直接引用变量名，不注入。
    apiKeyEnv: provider.apiKeyEnv ?? 'COLAX_PROVIDER_KEY',
    apiKey: configured.apiKey ?? process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? '',
    compat: provider.compat,
    contextWindow,
    maxOutput,
    reasoning: provider.reasoning || session.reasoningEffort !== null,
    reasoningEffort: session.reasoningEffort,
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
  return `${route.provider}|${route.model}|${route.baseUrl}|${route.contextWindow}|${String(route.maxOutput)}|${String(route.reasoning)}|${String(route.reasoningEffort)}|${wireForKind(route.kind)}|${JSON.stringify(route.models)}`
}

/**
 * 解析 Harness 插件入口：优先仓库开发路径，其次桌面运行时部署路径。
 *
 * @param id 插件 id
 * @param candidates 候选入口绝对路径
 * @returns 命中的插件条目；均不存在时返回 undefined
 */
function resolvePluginEntry(
  id: string,
  candidates: readonly string[],
): { id: string; entry: string } | undefined {
  const entry = candidates.find((candidate) => existsSync(candidate))
  return entry === undefined ? undefined : { id, entry }
}

/**
 * 追加到 SDK profile 的插件 loader 条目。
 *
 * 瞬态增量桥未构建时跳过，聊天回落为仅持久事件；WebCLI 工具插件在
 * 桌面运行时与开发仓库中路径不同，按候选顺序解析。
 *
 * @returns YAML insert 段；没有可用插件时返回空串
 */
function bridgeEntry(): string {
  const root = repoRoot()
  const entries = [
    resolvePluginEntry('chat-stream-bridge', [
      join(root, 'apps', 'hola', 'harness-plugins', 'chat-stream-bridge', 'lib', 'index.js'),
      join(root, 'node_modules', '@colax', 'chat-stream-bridge', 'lib', 'index.js'),
    ]),
    env.WEBCLI_ENABLED
      ? resolvePluginEntry('hola-webcli', [
          join(root, 'apps', 'hola', 'harness-plugins', 'hola-webcli', 'lib', 'index.js'),
          join(root, 'node_modules', '@colax', 'hola-webcli', 'lib', 'index.js'),
        ])
      : undefined,
  ].filter((item): item is { id: string; entry: string } => item !== undefined)
  if (entries.length === 0) return ''
  const lines = entries.map(
    (item) => `    - id: ${item.id}\n      name: ${JSON.stringify(item.entry)}`,
  )
  return `\n- insert:\n${lines.join('\n')}\n`
}

/**
 * 给没有自有 patch 的内置路由补一个只含增量桥的 patch 文件。
 *
 * @param home 用户 DSH_HOME
 * @param route 已解析路由
 * @returns 可能带 patch 的路由
 */
async function attachBridgePatch(home: string, route: ChatRoute): Promise<ChatRoute> {
  if (route.patch !== undefined) {
    return route
  }
  const entry = bridgeEntry()
  if (entry === '') {
    return route
  }
  const path = join(home, 'sdk-bridge.patch.yml')
  await writeFile(path, entry.trimStart(), 'utf8')
  route.patch = path
  return route
}

async function writeChatPatch(
  home: string,
  route: ChatRoute,
  label = 'Hola Chat',
  kind: ProviderKind = 'custom',
): Promise<string> {
  const path = join(home, 'sdk-chat.patch.yml')
  const reasoning = route.reasoning
    ? '{ off: null, low: "low", medium: "medium", high: "high" }'
    : 'false'
  const models = route.models.map((entry) => {
    const contextWindow = entry.contextWindow ?? route.contextWindow
    const maxOutput = entry.maxOutput ?? route.maxOutput
    const maxTokens = maxOutput === null ? '' : `\n            maxTokens: ${String(maxOutput)}`
    return `          - id: ${JSON.stringify(entry.id)}
            name: ${JSON.stringify(entry.id)}
            contextWindow: ${String(contextWindow)}${maxTokens}
            reasoningEfforts: ${reasoning}`
  })
  const compat =
    route.compat === null
      ? ''
      : `        compat:\n${Object.entries(route.compat)
          .map(([key, value]) => `          ${key}: ${JSON.stringify(value)}`)
          .join('\n')}\n`
  const body = `- id: llm-pi-ai
  config:
    providers:
      ${route.provider}:
        displayName: ${JSON.stringify(label)}
        api: ${wireForKind(kind)}
        baseURL: ${JSON.stringify(route.baseUrl)}
        apiKeyEnv: ${route.apiKeyEnv}
${compat}        models:
${models.join('\n')}
${bridgeEntry()}`
  await writeFile(path, body, 'utf8')
  return path
}
