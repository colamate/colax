/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 排队中的用户输入：本地回显消息 id 与待发送文本。 */
export interface QueuedPrompt {
  readonly messageId: number
  readonly text: string
}

/** 当前会话的 steering 队列操作封装，便于纯函数测试与 ref 持有。 */
export interface SteeringQueue {
  enqueue(text: string, messageId: number): void
  dequeue(): QueuedPrompt | undefined
  clear(): void
  size(): number
  peek(): QueuedPrompt | undefined
}

/**
 * 创建进程内 steering 队列；每次出队只取一条，保持提交顺序。
 *
 * @returns 队列控制器
 */
export function createSteeringQueue(): SteeringQueue {
  let items: QueuedPrompt[] = []
  return {
    enqueue(text, messageId) {
      items = [...items, { text, messageId }]
    },
    dequeue() {
      const [first, ...rest] = items
      items = rest
      return first
    },
    clear() {
      items = []
    },
    size: () => items.length,
    peek: () => items[0],
  }
}
