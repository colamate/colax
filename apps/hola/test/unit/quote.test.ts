/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { appendQuote } from '@/pages/sessions/lib/quote'

describe('消息引用', () => {
  it('多行文本转为 Markdown 引用块', () => {
    expect(appendQuote('', '第一行\n\n第二行')).toBe('> 第一行\n>\n> 第二行\n\n')
  })

  it('拼接到已有草稿并保持空文本不变', () => {
    expect(appendQuote('继续分析', '一段话')).toBe('继续分析\n\n> 一段话\n\n')
    expect(appendQuote('原样', '   ')).toBe('原样')
  })

  it('统一 CRLF 换行', () => {
    expect(appendQuote('', 'a\r\nb')).toBe('> a\n> b\n\n')
  })
})
