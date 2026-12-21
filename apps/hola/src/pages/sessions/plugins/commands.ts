/**
 * @name commands.ts
 * @description DSH 原生斜杠命令内置目录（与 dsh-commands 内置定义保持一致）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { CommandContribution, PluginDefinition } from '@/widgets/plugins'

/** DSH 原生斜杠命令内置目录（与 dsh-commands 内置定义保持一致）。 */
export const SLASH_COMMANDS: readonly CommandContribution[] = [
  {
    point: 'command',
    id: 'model',
    name: 'model',
    aliases: ['模型'],
    description: '切换当前会话使用的模型',
    kind: 'popupSelect',
    order: 50,
  },
  {
    point: 'command',
    id: 'goal',
    name: 'goal',
    aliases: ['目标'],
    description: '设置或查看当前会话的长期目标',
    kind: 'execute',
    order: 100,
  },
  {
    point: 'command',
    id: 'plan',
    name: 'plan',
    aliases: ['计划'],
    description: '进入/退出计划模式',
    kind: 'execute',
    order: 200,
  },
  {
    point: 'command',
    id: 'feedback',
    name: 'feedback',
    aliases: ['反馈'],
    description: '提交当前会话的反馈',
    kind: 'execute',
    order: 300,
  },
  {
    point: 'command',
    id: 'compact',
    name: 'compact',
    aliases: ['压缩'],
    description: '压缩当前会话上下文',
    kind: 'execute',
    order: 400,
  },
  {
    point: 'command',
    id: 'permission',
    name: 'permission',
    aliases: ['权限'],
    description: '查看或切换会话权限策略',
    kind: 'popupSelect',
    order: 500,
  },
  {
    point: 'command',
    id: 'export',
    name: 'export',
    aliases: ['导出'],
    description: '导出当前会话日志',
    kind: 'execute',
    order: 600,
  },
]

/** 斜杠命令插件：把内置命令目录注册到 `command` 贡献点。 */
export const commandsPlugin: PluginDefinition = {
  id: 'hola.sessions.commands',
  activate(context) {
    for (const command of SLASH_COMMANDS) {
      context.register('command', command)
    }
  },
}
