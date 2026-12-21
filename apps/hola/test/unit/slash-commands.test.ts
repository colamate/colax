/**
 * @name slash-commands.test.ts
 * @description 自动化测试：斜杠命令目录
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  filterSlashCommands,
  mergeHostCommands,
  resolveSlashInput,
  slashCommandQuery,
} from '@/pages/sessions/lib/slash-commands'
import { SLASH_COMMANDS } from '@/pages/sessions/plugins/commands'

describe('斜杠命令目录', () => {
  it('覆盖 DSH 内置命令与客户端选择器命令并支持中英文筛选', () => {
    expect(SLASH_COMMANDS.map((item) => item.name)).toEqual([
      'model',
      'goal',
      'plan',
      'feedback',
      'compact',
      'permission',
      'export',
    ])
    expect(filterSlashCommands('com', SLASH_COMMANDS).map((item) => item.id)).toEqual(['compact'])
    expect(filterSlashCommands('压缩', SLASH_COMMANDS).map((item) => item.id)).toEqual(['compact'])
    expect(filterSlashCommands('', SLASH_COMMANDS).length).toBe(SLASH_COMMANDS.length)
  })

  it('只在前导斜杠且尚未输入参数时展示命令面板', () => {
    expect(slashCommandQuery('/')).toBe('')
    expect(slashCommandQuery('/co')).toBe('co')
    expect(slashCommandQuery('/compact')).toBe('compact')
    expect(slashCommandQuery('/compact 现在')).toBeNull()
    expect(slashCommandQuery('普通文本 /x')).toBeNull()
  })

  it('解析完整命令、别名与参数，并识别未知命令', () => {
    expect(resolveSlashInput('普通文本', SLASH_COMMANDS)).toEqual({ kind: 'none' })
    const compact = resolveSlashInput('/compact', SLASH_COMMANDS)
    expect(compact.kind).toBe('command')
    if (compact.kind === 'command') {
      expect(compact.command.name).toBe('compact')
      expect(compact.args).toBe('')
    }
    const permission = resolveSlashInput('/权限 read-only', SLASH_COMMANDS)
    expect(permission.kind).toBe('command')
    if (permission.kind === 'command') {
      expect(permission.command.name).toBe('permission')
      expect(permission.command.kind).toBe('popupSelect')
      expect(permission.args).toBe('read-only')
    }
    expect(resolveSlashInput('/unknown', SLASH_COMMANDS)).toEqual({
      kind: 'unknown',
      name: 'unknown',
    })
    expect(resolveSlashInput('/', SLASH_COMMANDS)).toEqual({ kind: 'unknown', name: '' })
  })

  it('合并 Host 命令目录：保留客户端选择器、过滤 Host 不支持的执行命令并补齐新增命令', () => {
    const host = [
      {
        name: 'compact',
        aliases: ['压缩'],
        description: 'Host 压缩',
        kind: 'execute' as const,
      },
      {
        name: 'status',
        aliases: [],
        description: 'Host 状态',
        kind: 'execute' as const,
      },
    ]
    const merged = mergeHostCommands(SLASH_COMMANDS, host)
    expect(merged.map((item) => item.name)).toEqual(['model', 'compact', 'permission', 'status'])
    expect(merged.find((item) => item.name === 'compact')?.description).toBe('Host 压缩')
  })
})
