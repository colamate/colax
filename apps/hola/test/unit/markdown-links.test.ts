/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { parseFileLink } from '@/widgets/lib/markdown-links'

describe('Markdown 文件链接解析', () => {
  it('支持相对路径与 #L 行号', () => {
    expect(parseFileLink('src/foo.ts#L12')).toEqual({ path: 'src/foo.ts', line: 12 })
    expect(parseFileLink('./docs/a.md#L3-L8')).toEqual({ path: 'docs/a.md', line: 3 })
  })

  it('支持冒号行号与 file:// 前缀', () => {
    expect(parseFileLink('src/foo.ts:42')).toEqual({ path: 'src/foo.ts', line: 42 })
    expect(parseFileLink('file:///tmp/a.ts#L5')).toEqual({ path: '/tmp/a.ts', line: 5 })
  })

  it('外部链接、锚点、空链接与无行号路径按预期返回', () => {
    expect(parseFileLink('https://example.com/a.ts#L1')).toBeNull()
    expect(parseFileLink('#heading')).toBeNull()
    expect(parseFileLink('')).toBeNull()
    expect(parseFileLink('docs/readme.md')).toEqual({ path: 'docs/readme.md', line: null })
  })

  it('Windows 盘符不被误判为冒号行号', () => {
    expect(parseFileLink('C:\\repo\\a.ts')).toEqual({ path: 'C:\\repo\\a.ts', line: null })
  })
})
