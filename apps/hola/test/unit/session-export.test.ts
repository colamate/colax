/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { exportFilename, exportMimeType, parseExportCommandArg } from '@/pages/sessions/lib/export'

describe('会话导出工具', () => {
  it('生成安全下载文件名并回退空标题', () => {
    expect(exportFilename(' 项目/计划: v1? ', 'markdown')).toBe('项目 计划 v1.md')
    expect(exportFilename('', 'json')).toBe('session.json')
    expect(exportMimeType('markdown')).toContain('text/markdown')
    expect(exportMimeType('json')).toContain('application/json')
  })

  it('解析 /export 格式参数并提示非法用法', () => {
    expect(parseExportCommandArg('')).toEqual({ ok: true, format: 'markdown' })
    expect(parseExportCommandArg('MD')).toEqual({ ok: true, format: 'markdown' })
    expect(parseExportCommandArg('json')).toEqual({ ok: true, format: 'json' })
    expect(parseExportCommandArg('pdf')).toEqual({
      ok: false,
      message: '用法：/export [markdown|json]',
    })
  })
})
