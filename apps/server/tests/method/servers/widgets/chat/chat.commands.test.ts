/**
 * @name chat.commands.test.ts
 * @description 自动化测试：Host 斜杠命令目录
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  CHAT_COMMANDS,
  listChatCommands,
  parseSlashCommand,
} from '../../../../../src/servers/widgets/chat/chat.commands.js'

describe('Host 斜杠命令目录', () => {
  it('列出 DSH 内置命令与交互类型', () => {
    const commands = listChatCommands()
    expect(commands.map((item) => item.name)).toEqual([
      'goal',
      'plan',
      'feedback',
      'compact',
      'permission',
      'export',
    ])
    expect(commands.find((item) => item.name === 'permission')?.kind).toBe('popupSelect')
    expect(commands.find((item) => item.name === 'compact')?.kind).toBe('execute')
    expect(commands).toEqual([...CHAT_COMMANDS])
  })

  it('解析命令、中文别名与参数', () => {
    expect(parseSlashCommand('普通文本')).toEqual({ kind: 'none' })
    const parsed = parseSlashCommand('/权限 read-only')
    expect(parsed.kind).toBe('command')
    if (parsed.kind === 'command') {
      expect(parsed.command.name).toBe('permission')
      expect(parsed.args).toBe('read-only')
    }
    const compact = parseSlashCommand('/compact')
    expect(compact.kind).toBe('command')
    if (compact.kind === 'command') expect(compact.args).toBe('')
  })

  it('未知命令返回 unknown，调用方不得降级为普通提示词', () => {
    expect(parseSlashCommand('/model')).toEqual({ kind: 'unknown', name: 'model', args: '' })
    expect(parseSlashCommand('/')).toEqual({ kind: 'unknown', name: '', args: '' })
    expect(parseSlashCommand('/demo-skill 参数')).toEqual({
      kind: 'unknown',
      name: 'demo-skill',
      args: '参数',
    })
  })
})
