/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** Host 斜杠命令目录条目；`kind` 决定客户端交互方式。 */
export interface HostChatCommand {
  readonly name: string
  readonly aliases: readonly string[]
  readonly description: string
  readonly kind: 'execute' | 'action' | 'popupSelect'
}
