/**
 * @name chat-frame.ts
 * @description SSE 帧处理器依赖的状态写入函数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { Dispatch, SetStateAction } from 'react'

import type { ChatFrame, ChatMessage } from '@widget/api/interface/sessions'
import { appendDelta, finishStreaming, settleMessage } from '@pages/sessions/lib/chat-stream'

/** SSE 帧处理器依赖的状态写入函数。 */
export interface ChatFrameTargets {
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>
  setError: (error: string | null) => void
  setStreaming: Dispatch<SetStateAction<boolean>>
  setStopped: Dispatch<SetStateAction<boolean>>
}

/**
 * 把一帧服务端 SSE 事件合并进本地消息列表。
 * 状态帧只驱动轮询，不生成第二套进度文案；运行状态由消息尾部统一展示。
 *
 * @param frame 服务端 SSE 帧
 * @param targets 消息列表与运行状态 setter
 */
export function applyChatFrame(frame: ChatFrame, targets: ChatFrameTargets): void {
  const { setMessages, setError, setStreaming, setStopped } = targets
  if (frame.type === 'status') {
    return
  }
  if (frame.type === 'assistant') {
    setMessages((current) =>
      settleMessage(current, 'assistant', frame.text, frame.model, frame.usage),
    )
  } else if (frame.type === 'assistant-delta') {
    setMessages((current) => appendDelta(current, 'assistant', frame.text))
  } else if (frame.type === 'reasoning') {
    setMessages((current) => settleMessage(current, 'reasoning', frame.text))
  } else if (frame.type === 'reasoning-delta') {
    setMessages((current) => appendDelta(current, 'reasoning', frame.text))
  } else if (frame.type === 'tool-call') {
    setMessages((current) => [
      ...current,
      {
        id: -Date.now() - Math.random(),
        role: 'tool',
        text: frame.name,
        createdAt: new Date().toISOString(),
        tool: {
          callId: frame.callId,
          name: frame.name,
          arguments: frame.arguments,
          status: 'running',
        },
      },
    ])
  } else if (frame.type === 'tool-result') {
    setMessages((current) =>
      current.map((item) =>
        item.role === 'tool' && item.tool?.callId === frame.callId
          ? {
              ...item,
              tool: {
                ...item.tool,
                output: frame.output,
                isError: frame.isError,
                status: frame.isError ? 'error' : 'done',
                finishedAt: new Date().toISOString(),
              },
            }
          : item,
      ),
    )
  } else if (frame.type === 'stopped') {
    setStopped(true)
    setStreaming(false)
    setMessages((current) => [
      ...finishStreaming(current),
      {
        id: -Date.now() - Math.random(),
        role: 'stopped',
        text: '已停止生成',
        createdAt: new Date().toISOString(),
      },
    ])
  } else if (frame.type === 'notice') {
    const notice = frame.notice
    setMessages((current) => {
      if (notice.kind === 'command' && notice.status !== 'running') {
        for (let index = current.length - 1; index >= 0; index -= 1) {
          const item = current[index]
          if (item?.role === 'user' || item?.role === 'assistant') break
          if (
            item?.role === 'notice' &&
            item.notice?.kind === 'command' &&
            item.notice.status === 'running'
          ) {
            return current.map((entry, entryIndex) =>
              entryIndex === index
                ? {
                    ...entry,
                    text: entry.notice?.title ?? notice.title,
                    createdAt: new Date().toISOString(),
                    notice: {
                      ...entry.notice,
                      ...notice,
                      title: entry.notice?.title ?? notice.title,
                    },
                  }
                : entry,
            )
          }
        }
      }
      return [
        ...current,
        {
          id: -Date.now() - Math.random(),
          role: 'notice',
          text: notice.title,
          createdAt: new Date().toISOString(),
          notice,
        },
      ]
    })
  } else if (frame.type === 'error') {
    // 空闲超时是可继续的暂停态，由轮次卡片以中性提示展示，不弹红色错误横幅。
    const timeout =
      frame.code === 'CHAT_TIMEOUT' || /模型长时间无响应|模型响应超时|空闲超时/.test(frame.message)
    if (!timeout) setError(frame.message)
    setStreaming(false)
    setMessages((current) => finishStreaming(current))
  } else if (frame.type === 'done') {
    setStreaming(false)
    setMessages((current) => finishStreaming(current))
  }
}
