/**
 * @name slash-commands.ts
 * @description 兼容旧调用方的斜杠命令类型别名。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { HostChatCommand } from '@/widgets/api/interface/commands'
import type { CommandContribution } from '@/widgets/plugins'

/** 兼容旧调用方的斜杠命令类型别名。 */
export type SlashCommand = CommandContribution

/** 斜杠输入解析结果：非命令、未知命令或已解析命令与参数。 */
export type SlashResolution =
  | { readonly kind: 'none' }
  | { readonly kind: 'unknown'; readonly name: string }
  | { readonly kind: 'command'; readonly command: SlashCommand; readonly args: string }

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
      command.aliases.some((alias) => alias.toLowerCase().includes(term)),
  )
}

/** 判断草稿是否处于斜杠命令输入态（只含命令名，尚无参数）。 */
export function slashCommandQuery(draft: string): string | null {
  if (!draft.startsWith('/')) return null
  const rest = draft.slice(1)
  if (rest.includes('\n') || /\s/.test(rest)) return null
  return rest
}

/**
 * 解析完整斜杠输入（命令名或别名 + 参数）。
 *
 * @param draft 输入框草稿
 * @param commands 当前命令目录
 * @returns 非斜杠输入返回 none；未匹配返回 unknown；匹配返回 command 与 args
 */
export function resolveSlashInput(
  draft: string,
  commands: readonly SlashCommand[],
): SlashResolution {
  const trimmed = draft.trim()
  if (!trimmed.startsWith('/')) return { kind: 'none' }
  const match = /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(trimmed)
  if (match === null) return { kind: 'unknown', name: '' }
  const name = match[1] ?? ''
  const term = name.toLowerCase()
  const command = commands.find(
    (item) =>
      item.name.toLowerCase() === term ||
      item.aliases.some((alias) => alias.toLowerCase() === term),
  )
  if (command === undefined) return { kind: 'unknown', name }
  return { kind: 'command', command, args: (match[2] ?? '').trim() }
}

/**
 * 合并本地命令贡献与 Host 命令目录：
 * - 客户端 popupSelect 命令（如 /model）始终保留；
 * - Host 执行的命令只有在 Host 声明存在时才展示，并用 Host 元数据校正描述与别名；
 * - Host 新增但本地未声明的命令自动补进目录末尾。
 *
 * @param local 本地 `command` 贡献点条目
 * @param host Host `/openbot/chat/commands` 返回的命令目录
 * @returns 合并后的命令列表
 */
export function mergeHostCommands(
  local: readonly SlashCommand[],
  host: readonly HostChatCommand[],
): SlashCommand[] {
  const byLookup = new Map<string, HostChatCommand>()
  for (const command of host) {
    byLookup.set(command.name.toLowerCase(), command)
    for (const alias of command.aliases) byLookup.set(alias.toLowerCase(), command)
  }
  const seen = new Set<string>()
  const merged: SlashCommand[] = []
  for (const command of local) {
    const hostCommand = byLookup.get(command.name.toLowerCase())
    if (command.kind !== 'popupSelect' && hostCommand === undefined) continue
    const canonical = hostCommand ?? command
    seen.add(canonical.name.toLowerCase())
    merged.push(
      hostCommand === undefined
        ? command
        : {
            ...command,
            description: hostCommand.description || command.description,
            aliases: hostCommand.aliases.length > 0 ? hostCommand.aliases : command.aliases,
          },
    )
  }
  let order = 900
  for (const command of host) {
    if (seen.has(command.name.toLowerCase())) continue
    seen.add(command.name.toLowerCase())
    merged.push({
      point: 'command',
      id: command.name,
      name: command.name,
      aliases: [...command.aliases],
      description: command.description,
      kind: command.kind,
      order: order++,
    })
  }
  return merged
}
