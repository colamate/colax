/**
 * @name accent.test.ts
 * @description 自动化测试：accentTokens
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { accentTokens } from '@/common/config/accent'

describe('accentTokens', () => {
  it('把主色展开为柔光底与反白文字', () => {
    const tokens = accentTokens('#4176e6', false)
    expect(tokens.accent).toBe('#4176e6')
    expect(tokens.soft).toBe('rgba(65, 118, 230, 0.1)')
    expect(tokens.fg).toBe('#ffffff')
  })

  it('暗色主题使用更高的柔光透明度', () => {
    expect(accentTokens('#4176e6', true).soft).toBe('rgba(65, 118, 230, 0.16)')
  })

  it('浅色强调色自动改用深色文字', () => {
    expect(accentTokens('#d97706', false).fg).toBe('#0f1115')
  })

  it('非法色值回退默认蓝，不会写入坏令牌', () => {
    const tokens = accentTokens('red', false)
    expect(tokens.accent).toBe('#4176e6')
    expect(tokens.soft).toContain('rgba(65, 118, 230')
  })
})
