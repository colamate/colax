/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import {
  filterSlashCommands,
  slashCommandQuery,
  SLASH_COMMANDS,
} from '@/pages/sessions/lib/slash-commands'

describe('斜杠命令目录', () => {
  it('覆盖 DSH 内置命令并支持中英文筛选', () => {
    expect(SLASH_COMMANDS.map((item) => item.name)).toEqual([
      'goal',
      'plan',
      'feedback',
      'compact',
      'permission',
      'export',
    ])
    expect(filterSlashCommands('com').map((item) => item.id)).toEqual(['compact'])
    expect(filterSlashCommands('压缩').map((item) => item.id)).toEqual(['compact'])
    expect(filterSlashCommands('').length).toBe(SLASH_COMMANDS.length)
  })

  it('只在前导斜杠且尚未输入参数时展示命令面板', () => {
    expect(slashCommandQuery('/')).toBe('')
    expect(slashCommandQuery('/co')).toBe('co')
    expect(slashCommandQuery('/compact')).toBe('compact')
    expect(slashCommandQuery('/compact 现在')).toBeNull()
    expect(slashCommandQuery('普通文本 /x')).toBeNull()
  })
})
