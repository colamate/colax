/**
 * @name chat-stream.ts
 * @description 追加一段增量文本：同一角色紧邻的流式草稿合并，否则新开一条。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  ChatLiveSnapshot,
  ChatMessage,
  ChatUsage,
} from '../../../widgets/api/interface/sessions'

export type StreamRole = 'assistant' | 'reasoning'

/**
 * 追加一段增量文本：同一角色紧邻的流式草稿合并，否则新开一条。
 *
 * @param messages 当前消息列表
 * @param role 增量归属角色
 * @param text 本次增量
 * @returns 新列表
 */
export function appendDelta(
  messages: readonly ChatMessage[],
  role: StreamRole,
  text: string,
): ChatMessage[] {
  if (text === '') {
    return [...messages]
  }
  const last = messages[messages.length - 1]
  if (last !== undefined && last.role === role && last.streaming === true) {
    return [...messages.slice(0, -1), { ...last, text: last.text + text }]
  }
  return [
    ...messages,
    {
      id: -Date.now() - Math.random(),
      role,
      text,
      createdAt: new Date().toISOString(),
      streaming: true,
    },
  ]
}

/**
 * 持久消息到达时收口：替换同角色流式草稿，避免增量与最终全文重复。
 *
 * @param messages 当前消息列表
 * @param role 角色
 * @param text 最终全文
 * @param model 实际生成该回复的模型 id；缺省时不覆盖
 * @param usage 本次助手消息的 token 用量；缺省时不覆盖
 * @returns 新列表
 */
export function settleMessage(
  messages: readonly ChatMessage[],
  role: StreamRole,
  text: string,
  model?: string,
  usage?: ChatUsage,
): ChatMessage[] {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const item = messages[index]
    if (item?.role === role && item.streaming === true) {
      const next = [...messages]
      next[index] = {
        ...item,
        text,
        streaming: false,
        ...(model === undefined || model === '' ? {} : { model }),
        ...(usage === undefined ? {} : { usage }),
      }
      return next
    }
  }
  return [
    ...messages,
    {
      id: -Date.now() - Math.random(),
      role,
      text,
      createdAt: new Date().toISOString(),
      ...(model === undefined || model === '' ? {} : { model }),
      ...(usage === undefined ? {} : { usage }),
    },
  ]
}

/**
 * 结束本轮：清除所有流式草稿标记，保留已收到的部分文本。
 *
 * @param messages 当前消息列表
 * @returns 新列表
 */
export function finishStreaming(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.map((item) => (item.streaming === true ? { ...item, streaming: false } : item))
}
/**
 * 把服务端实时快照合并到历史消息之后。
 *
 * 快照只包含尚未落库的增量：落库片段的缓冲会由服务端清空，
 * 这里再按 callId / 文本去重，避免轮询与历史同时命中造成重复气泡。
 *
 * @param messages 已落库消息，按顺序
 * @param live 运行中快照；空闲时为 null
 * @returns 追加了实时进度的消息列表
 */
export function mergeLiveMessages(
  messages: readonly ChatMessage[],
  live: ChatLiveSnapshot | null,
): ChatMessage[] {
  if (live === null) return [...messages]
  const createdAt = new Date(live.updatedAt).toISOString()
  const next = [...messages]
  const knownCalls = new Set<string>()
  for (const item of next) {
    if (item.role === 'tool' && item.tool !== undefined) knownCalls.add(item.tool.callId)
  }
  let toolIndex = 0
  for (const tool of live.tools) {
    if (knownCalls.has(tool.callId)) continue
    next.push({
      id: LIVE_TOOL_BASE - toolIndex,
      role: 'tool',
      text: tool.name,
      createdAt,
      tool: {
        callId: tool.callId,
        name: tool.name,
        arguments: '',
        status: tool.status,
      },
    })
    toolIndex += 1
  }
  // 只与列表尾部同角色消息比较：落库片段一定是最后一条，避免误命中上一轮同文。
  const tail = (role: ChatMessage['role']): ChatMessage | undefined => {
    const item = next[next.length - 1]
    return item?.role === role ? item : undefined
  }
  if (live.reasoning !== '' && tail('reasoning')?.text !== live.reasoning) {
    next.push({
      id: LIVE_REASONING_ID,
      role: 'reasoning',
      text: live.reasoning,
      createdAt,
      streaming: true,
    })
  }
  if (live.text !== '' && tail('assistant')?.text !== live.text) {
    next.push({
      id: LIVE_TEXT_ID,
      role: 'assistant',
      text: live.text,
      createdAt,
      streaming: true,
    })
  }
  return next
}

/** 本地合成的实时消息使用固定负 id，轮询刷新时保持 React key 稳定。 */
const LIVE_REASONING_ID = -1_000_001
const LIVE_TEXT_ID = -1_000_002
const LIVE_TOOL_BASE = -1_000_100
