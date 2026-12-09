/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { parseConfig } from '@/pages/assets/lib/asset-config'

describe('parseConfig', () => {
  it('空输入视为未配置', () => {
    expect(parseConfig('')).toBeUndefined()
    expect(parseConfig('   ')).toBeUndefined()
  })

  it('合法对象正常解析', () => {
    expect(parseConfig('{"command":"npx"}')).toEqual({ command: 'npx' })
  })

  it('数组与原始值被拒绝', () => {
    expect(() => parseConfig('[1]')).toThrow('配置必须是 JSON 对象')
    expect(() => parseConfig('"x"')).toThrow('配置必须是 JSON 对象')
    expect(() => parseConfig('null')).toThrow('配置必须是 JSON 对象')
  })

  it('非法 JSON 抛原生解析错误', () => {
    expect(() => parseConfig('{oops')).toThrow()
  })
})
