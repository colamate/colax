/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ChatMessage } from '../api/interface/sessions'

/** 一轮助手回复：思考、工具调用与结论同属一次回复，在界面上合并展示。 */
export interface AssistantTurn {
  key: string
  reasoning: ChatMessage[]
  tools: ChatMessage[]
  texts: ChatMessage[]
  stopped: ChatMessage | null
  createdAt: string
}

export type ConversationItem =
  | { kind: 'user'; message: ChatMessage }
  | { kind: 'assistant'; turn: AssistantTurn }
  | { kind: 'notice'; message: ChatMessage }

/**
 * 把平铺的消息流按轮次分组：一条用户消息之后、下一条用户消息之前的所有
 * 助手侧消息（思考 / 工具 / 结论）合并为一轮，避免工具与结论割裂成两个气泡。
 */
export function groupConversation(messages: readonly ChatMessage[]): ConversationItem[] {
  const items: ConversationItem[] = []
  // 经函数返回初始化，避免 TS 把字面量 null 的收窄带入闭包内赋值后的判断。
  const noTurn = (): AssistantTurn | null => null
  let current: AssistantTurn | null = noTurn()

  const flush = (): void => {
    if (current !== null) {
      items.push({ kind: 'assistant', turn: current })
      current = null
    }
  }

  const ensureTurn = (message: ChatMessage): AssistantTurn => {
    if (current === null) {
      current = {
        key: `turn-${message.id}`,
        reasoning: [],
        tools: [],
        texts: [],
        stopped: null,
        createdAt: message.createdAt,
      }
    }
    current.createdAt = message.createdAt
    return current
  }

  for (const message of messages) {
    if (message.role === 'user') {
      flush()
      items.push({ kind: 'user', message })
      continue
    }
    if (message.role === 'stopped') {
      if (current === null) {
        items.push({ kind: 'notice', message })
      } else {
        current.stopped = message
        current.createdAt = message.createdAt
      }
      continue
    }
    const turn = ensureTurn(message)
    if (message.role === 'reasoning') {
      turn.reasoning.push(message)
    } else if (message.role === 'tool') {
      turn.tools.push(message)
    } else {
      turn.texts.push(message)
    }
  }
  flush()
  return items
}

/** 一轮回复中可复制的结论正文，多段之间保留空行分隔。 */
export function turnText(turn: AssistantTurn): string {
  return turn.texts.map((item) => item.text).join('\n\n')
}
