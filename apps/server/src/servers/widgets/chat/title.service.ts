/**
 * @name title.service.ts
 * @description 生成标题的提示词；只要求模型输出标题本身，便于直接清洗。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { generateText } from 'ai'
import { and, eq } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import { holaSessions } from '../../common/database/schema.js'
import { env } from '../../common/libs/env.js'
import { resolveChatProvider } from '../openbot/providers/providers.service.js'
import { deriveSessionTitle } from '../session/session.service.js'

const TITLE_MAX_LENGTH = 20

/**
 * 生成标题的提示词；只要求模型输出标题本身，便于直接清洗。
 *
 * @param firstText 用户第一条消息
 * @returns 提示词
 */
export function buildTitlePrompt(firstText: string): string {
  return [
    '你是一个会话标题生成器。根据用户的第一条消息，生成一个简洁的中文标题，最多 12 个汉字。',
    '只输出标题本身，不要引号、标点、前缀或解释。',
    '',
    '用户消息：',
    firstText,
  ].join('\n')
}

/**
 * 清洗模型返回的标题：取首个非空行、去引号/标记、折叠空白并限制长度。
 *
 * @param raw 模型原始输出
 * @returns 可直接落库的标题；无有效内容时为空串
 */
export function cleanGeneratedTitle(raw: string): string {
  const line = raw
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item !== '')
  if (line === undefined) return ''
  const stripped = line
    .replace(/^[#*\s"'“”‘’《》【】]+/u, '')
    .replace(/[#*\s"'“”‘’《》【】。.!！?？]+$/u, '')
    .trim()
  const characters = Array.from(stripped)
  if (characters.length === 0) return ''
  if (characters.length <= TITLE_MAX_LENGTH) return stripped
  return `${characters.slice(0, TITLE_MAX_LENGTH - 1).join('')}…`
}

function apiKeyOf(
  provider: {
    apiKeyEnv: string | null
  },
  stored: string | undefined,
): string | undefined {
  if (stored !== undefined && stored !== '') return stored
  if (provider.apiKeyEnv === null || provider.apiKeyEnv === '') return undefined
  const value = process.env[provider.apiKeyEnv]
  return value === undefined || value === '' ? undefined : value
}

/**
 * 用会话当前选中的供应商与模型异步生成会话标题。
 * 会话未覆盖模型时回落到供应商默认模型，保证切模型后标题也跟随新模型。
 *
 * 只在首条用户消息后调用；仅当标题仍是首句自动标题时覆盖，用户手动改名不会被覆盖。
 * 未配置供应商/密钥、测试环境或关闭开关时静默跳过。
 *
 * @param ownerId 会话归属用户
 * @param sessionId 会话 id
 * @param firstText 首条用户消息
 * @param selection 会话当前绑定的供应商类型与模型
 * @sideEffect 可能更新 `hola_sessions.title`
 */
export async function suggestSessionTitle(
  ownerId: string,
  sessionId: string,
  firstText: string,
  selection?: { providerKind: string | null; model: string | null },
): Promise<void> {
  if (process.env.NODE_ENV === 'test' || env.HOLA_AUTO_TITLE !== 'true') {
    return
  }
  const resolved = await resolveChatProvider(
    ownerId,
    selection?.providerKind === null || selection?.providerKind === undefined
      ? undefined
      : (selection.providerKind as 'openai' | 'anthropic' | 'deepseek' | 'custom'),
  ).catch(() => undefined)
  if (resolved === undefined) return
  const provider = resolved.provider
  const modelId = selection?.model ?? provider.model
  if (modelId === null || modelId === '') return
  const apiKey = apiKeyOf(provider, resolved.apiKey)
  if (apiKey === undefined) return

  let model
  if (provider.kind === 'anthropic') {
    model = createAnthropic({
      apiKey,
      ...(provider.baseUrl === null ? {} : { baseURL: provider.baseUrl }),
    })(modelId)
  } else {
    if (provider.baseUrl === null || provider.baseUrl === '') return
    model = createOpenAICompatible({
      name: provider.label === '' ? 'colax-title' : provider.label,
      apiKey,
      baseURL: provider.baseUrl,
    })(modelId)
  }

  const result = await generateText({
    model,
    prompt: buildTitlePrompt(firstText),
    maxOutputTokens: 40,
    temperature: 0.2,
    maxRetries: 1,
    // 标题是旁路增强，超时后放弃，避免长时间占用连接。
    abortSignal: AbortSignal.timeout(15_000),
  })
  const title = cleanGeneratedTitle(result.text)
  if (title === '') return

  await db
    .update(holaSessions)
    .set({ title })
    .where(
      and(
        eq(holaSessions.id, sessionId),
        eq(holaSessions.ownerId, ownerId),
        // 仅覆盖首句自动标题；手动重命名后不再改动。
        eq(holaSessions.title, deriveSessionTitle(firstText)),
      ),
    )
}
