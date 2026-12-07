/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ChatFrame, ChatMessage } from '../interface/sessions'
import { postChatStream, request } from '../lib/client'

/** 会话内 AI 对话接口（含 SSE 流）。 */
export const chatApi = {
  listChatMessages(id: string): Promise<{ messages: ChatMessage[] }> {
    return request<{ messages: ChatMessage[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages`,
      { method: 'GET' },
    )
  },

  /**
   * POST 一轮消息并消费 SSE 响应。EventSource 无法携带 bearer token，
   * 因此从普通已鉴权 fetch 读流。
   */
  async streamChatMessage(
    id: string,
    text: string,
    onFrame: (frame: ChatFrame) => void,
  ): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages`,
      JSON.stringify({ text }),
      onFrame,
    )
  },

  async regenerateChatMessage(id: string, onFrame: (frame: ChatFrame) => void): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/regenerate`,
      undefined,
      onFrame,
    )
  },

  stopChat(id: string): Promise<{ stopped: boolean }> {
    return request<{ stopped: boolean }>(`/openbot/chat/sessions/${encodeURIComponent(id)}/stop`, {
      method: 'POST',
    })
  },
}
