/**
 * @name commands.ts
 * @description Host 斜杠命令目录条目；`kind` 决定客户端交互方式。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Host 斜杠命令目录条目；`kind` 决定客户端交互方式。 */
export interface HostChatCommand {
  readonly name: string
  readonly aliases: readonly string[]
  readonly description: string
  readonly kind: 'execute' | 'action' | 'popupSelect'
}
