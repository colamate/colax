/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** DSH 原生斜杠命令的入口元数据（与 dsh-commands 内置定义保持一致）。 */
export interface SlashCommand {
  readonly id: 'goal' | 'plan' | 'feedback' | 'compact' | 'permission' | 'export'
  readonly name: string
  readonly aliases: readonly string[]
  readonly description: string
}

export const SLASH_COMMANDS: readonly SlashCommand[] = [
  {
    id: 'goal',
    name: 'goal',
    aliases: ['目标'],
    description: '设置或查看当前会话的长期目标',
  },
  {
    id: 'plan',
    name: 'plan',
    aliases: ['计划'],
    description: '进入/退出计划模式',
  },
  {
    id: 'feedback',
    name: 'feedback',
    aliases: ['反馈'],
    description: '提交当前会话的反馈',
  },
  {
    id: 'compact',
    name: 'compact',
    aliases: ['压缩'],
    description: '压缩当前会话上下文',
  },
  {
    id: 'permission',
    name: 'permission',
    aliases: ['权限'],
    description: '查看或切换会话权限策略',
  },
  {
    id: 'export',
    name: 'export',
    aliases: ['导出'],
    description: '导出当前会话日志',
  },
]

/**
 * 按输入筛选斜杠命令；query 不含前导 `/`，空字符串返回全部。
 *
 * @param query 用户已输入的斜杠命令前缀
 * @returns 命中命令，保持目录顺序
 */
export function filterSlashCommands(query: string): readonly SlashCommand[] {
  const term = query.trim().toLowerCase()
  if (term === '') return SLASH_COMMANDS
  return SLASH_COMMANDS.filter(
    (command) =>
      command.name.toLowerCase().includes(term) ||
      command.aliases.some((alias) => alias.includes(term)),
  )
}

/** 判断草稿是否处于斜杠命令输入态（只含命令名，尚无参数）。 */
export function slashCommandQuery(draft: string): string | null {
  if (!draft.startsWith('/')) return null
  const rest = draft.slice(1)
  if (rest.includes('\n') || /\s/.test(rest)) return null
  return rest
}
