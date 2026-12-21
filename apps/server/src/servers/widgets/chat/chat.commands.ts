/**
 * @name chat.commands.ts
 * @description Host 斜杠命令目录条目。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Host 斜杠命令目录条目。 */
export interface ChatCommandDescriptor {
  readonly name: string
  readonly aliases: readonly string[]
  readonly description: string
  readonly kind: 'execute' | 'action' | 'popupSelect'
}

/** 服务端维护的 DSH 内置斜杠命令目录；与客户端交互类型保持对齐。 */
export const CHAT_COMMANDS: readonly ChatCommandDescriptor[] = [
  {
    name: 'goal',
    aliases: ['目标'],
    description: '设置或查看当前会话的长期目标',
    kind: 'execute',
  },
  {
    name: 'plan',
    aliases: ['计划'],
    description: '进入/退出计划模式',
    kind: 'execute',
  },
  {
    name: 'feedback',
    aliases: ['反馈'],
    description: '提交当前会话的反馈',
    kind: 'execute',
  },
  {
    name: 'compact',
    aliases: ['压缩'],
    description: '压缩当前会话上下文',
    kind: 'execute',
  },
  {
    name: 'permission',
    aliases: ['权限'],
    description: '查看或切换会话权限策略',
    kind: 'popupSelect',
  },
  {
    name: 'export',
    aliases: ['导出'],
    description: '导出当前会话日志',
    kind: 'execute',
  },
]

/** 斜杠输入解析结果。 */
export type SlashCommandResolution =
  | { readonly kind: 'none' }
  | { readonly kind: 'unknown'; readonly name: string; readonly args: string }
  | { readonly kind: 'command'; readonly command: ChatCommandDescriptor; readonly args: string }

/**
 * 列出 Host 侧可用命令目录。
 *
 * @returns 命令描述数组（只读副本）
 */
export function listChatCommands(): ChatCommandDescriptor[] {
  return [...CHAT_COMMANDS]
}

/**
 * 解析斜杠命令输入；非斜杠文本返回 none，未知命令返回 unknown。
 *
 * @param text 用户输入文本
 */
export function parseSlashCommand(text: string): SlashCommandResolution {
  const trimmed = text.trim()
  if (!trimmed.startsWith('/')) return { kind: 'none' }
  const match = /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(trimmed)
  if (match === null) return { kind: 'unknown', name: '', args: '' }
  const name = match[1] ?? ''
  const args = (match[2] ?? '').trim()
  const term = name.toLowerCase()
  const command = CHAT_COMMANDS.find(
    (item) =>
      item.name.toLowerCase() === term ||
      item.aliases.some((alias) => alias.toLowerCase() === term),
  )
  if (command === undefined) return { kind: 'unknown', name, args }
  return { kind: 'command', command, args }
}
