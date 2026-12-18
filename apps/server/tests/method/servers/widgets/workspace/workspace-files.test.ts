/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { guessWorkspaceMime } from '../../../../../src/servers/widgets/workspace/workspace-files.service.js'

describe('工作区文件 MIME 推断', () => {
  it('按扩展名识别图片/PDF/文本，未知回退二进制流', () => {
    expect(guessWorkspaceMime('/tmp/a.PNG')).toBe('image/png')
    expect(guessWorkspaceMime('doc.pdf')).toBe('application/pdf')
    expect(guessWorkspaceMime('README.md')).toBe('text/markdown; charset=utf-8')
    expect(guessWorkspaceMime('archive.bin')).toBe('application/octet-stream')
  })
})
