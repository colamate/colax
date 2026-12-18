/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { normalizeBrowserUrl } from '@/pages/sessions/lib/browser-url'

describe('内嵌浏览器地址规范化', () => {
  it('缺省协议补 http，保留 http/https 地址', () => {
    expect(normalizeBrowserUrl('127.0.0.1:3000/healthz')).toEqual({
      ok: true,
      url: 'http://127.0.0.1:3000/healthz',
    })
    expect(normalizeBrowserUrl('https://example.com/a')).toEqual({
      ok: true,
      url: 'https://example.com/a',
    })
  })

  it('拒绝空值、危险协议、非法格式与带凭据地址', () => {
    expect(normalizeBrowserUrl('  ')).toEqual({ ok: false, message: '请输入要访问的地址' })
    expect(normalizeBrowserUrl('javascript:alert(1)').ok).toBe(false)
    expect(normalizeBrowserUrl('data:text/html,x').ok).toBe(false)
    expect(normalizeBrowserUrl('http://user:pass@example.com').ok).toBe(false)
    expect(normalizeBrowserUrl('http://').ok).toBe(false)
  })
})
