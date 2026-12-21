/**
 * @name provider-kind.test.ts
 * @description 自动化测试：kindMetaOf
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { FALLBACK_KINDS, kindMetaOf, wireLabel } from '@/pages/sessions/lib/provider-kind'

describe('kindMetaOf', () => {
  it('服务端元数据优先', () => {
    expect(kindMetaOf(FALLBACK_KINDS, 'deepseek').defaultModel).toBe('deepseek-chat')
  })

  it('服务端不可用时回退本地常量', () => {
    expect(kindMetaOf(null, 'custom').label).toBe('OpenAI 兼容')
    expect(kindMetaOf([], 'anthropic').wire).toBe('anthropic-messages')
  })
})

describe('wireLabel', () => {
  it('区分两种接线', () => {
    expect(wireLabel('anthropic-messages')).toBe('Anthropic 原生')
    expect(wireLabel('openai-completions')).toBe('OpenAI 兼容')
  })
})
