/**
 * @name format.test.ts
 * @description 自动化测试：prettyJson
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { prettyJson, timeLabel } from '@/widgets/lib/format'

describe('prettyJson', () => {
  it('合法 JSON 转为缩进格式', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}')
  })

  it('非法字符串原样返回', () => {
    expect(prettyJson('not-json')).toBe('not-json')
    expect(prettyJson('')).toBe('')
  })
})

describe('timeLabel', () => {
  it('当天只显示时分', () => {
    const now = new Date()
    const label = timeLabel(now.toISOString())
    expect(label).toContain(':')
    expect(label).not.toContain('/')
  })

  it('跨天追加月日', () => {
    const label = timeLabel('2020-01-02T03:04:05.000Z')
    expect(label).toContain(':')
    expect(label.length).toBeGreaterThan(5)
  })

  it('非法时间不抛异常', () => {
    expect(() => timeLabel('oops')).not.toThrow()
  })
})
