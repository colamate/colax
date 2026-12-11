/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import type { ModelChoice } from '@/pages/sessions/components/Composer'
import {
  contextOptions,
  filterModelChoices,
  formatPriceLabel,
  outputOptions,
  reasoningOptions,
} from '@/pages/sessions/lib/model-menu'

function choice(overrides: Partial<ModelChoice> = {}): ModelChoice {
  return {
    id: 'p1:gpt-4o',
    label: 'OpenAI · gpt-4o',
    kind: 'openai',
    model: 'gpt-4o',
    contextWindow: 131_072,
    maxOutput: 16_384,
    inputPrice: 2.5,
    outputPrice: 10,
    reasoningEfforts: null,
    reasoning: false,
    modalities: ['text'],
    ...overrides,
  }
}

describe('filterModelChoices', () => {
  const choices = [
    choice(),
    choice({
      id: 'p2:deepseek-chat',
      label: 'DeepSeek · deepseek-chat',
      kind: 'deepseek',
      model: 'deepseek-chat',
    }),
  ]

  it('空关键字返回全部', () => {
    expect(filterModelChoices(choices, '  ')).toHaveLength(2)
  })

  it('同时按模型名与供应商名匹配且忽略大小写', () => {
    expect(filterModelChoices(choices, 'DEEPSEEK').map((item) => item.model)).toEqual([
      'deepseek-chat',
    ])
    expect(filterModelChoices(choices, 'gpt-4o').map((item) => item.model)).toEqual(['gpt-4o'])
  })
})

describe('token 选项', () => {
  it('上下文受模型上限约束并保留会话值', () => {
    const options = contextOptions(choice({ contextWindow: 32_768 }), 65_536)
    const values = options.map((option) => option.value)
    expect(values[0]).toBe('')
    expect(values).toContain('32768')
    expect(values).toContain('65536')
    expect(values).not.toContain('131072')
  })

  it('上限未知时展示全部预设', () => {
    const options = outputOptions(choice({ maxOutput: null }), null)
    expect(options.map((option) => option.value)).toContain('65536')
  })

  it('上限较小时只保留不超过它的候选', () => {
    const options = outputOptions(choice({ maxOutput: 4096 }), null)
    expect(options.map((option) => option.value)).not.toContain('8192')
    expect(options.map((option) => option.value)).toContain('4096')
  })
})

describe('formatPriceLabel', () => {
  it('未知价格显示“未知”，零显示免费', () => {
    expect(formatPriceLabel(null)).toBe('未知')
    expect(formatPriceLabel(0)).toBe('免费')
  })

  it('按美元展示并保留必要精度', () => {
    expect(formatPriceLabel(2.5)).toBe('$2.50')
    expect(formatPriceLabel(0.15)).toBe('$0.15')
  })
})

describe('reasoningOptions', () => {
  it('模型声明档位时只保留可用项', () => {
    const options = reasoningOptions(choice({ reasoningEfforts: ['low', 'high'] }))
    expect(options.map((option) => option.value)).toEqual(['', 'off', 'low', 'high'])
  })

  it('未知档位时给出全部等级', () => {
    expect(reasoningOptions(choice()).map((option) => option.value)).toEqual([
      '',
      'off',
      'low',
      'medium',
      'high',
      'max',
    ])
  })
})
