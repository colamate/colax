/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { CommandContribution } from '@/widgets/plugins'

/** 兼容旧调用方的斜杠命令类型别名。 */
export type SlashCommand = CommandContribution

/**
 * 按输入筛选斜杠命令；query 不含前导 `/`，空字符串返回全部。
 *
 * @param query 用户已输入的斜杠命令前缀
 * @param commands 当前注册表中的命令目录
 * @returns 命中命令，保持目录顺序
 */
export function filterSlashCommands(
  query: string,
  commands: readonly SlashCommand[],
): readonly SlashCommand[] {
  const term = query.trim().toLowerCase()
  if (term === '') return commands
  return commands.filter(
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
