/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { modelLabel } from '@/widgets/lib/model-label'

describe('模型标签', () => {
  it('无供应商时明示本地体验模型', () => {
    expect(modelLabel(null, null)).toBe('本地体验模型')
  })

  it('已知模型名但未绑定供应商时直接展示模型名', () => {
    expect(modelLabel(null, 'deepseek-chat')).toBe('deepseek-chat')
  })

  it('已知供应商未知模型时展示供应商名', () => {
    expect(modelLabel('deepseek', null)).toBe('DeepSeek')
    expect(modelLabel('openai', null)).toBe('OpenAI')
    expect(modelLabel('anthropic', null)).toBe('Anthropic')
    expect(modelLabel('custom', null)).toBe('OpenAI 兼容')
  })

  it('供应商与模型齐全时组合展示', () => {
    expect(modelLabel('deepseek', 'deepseek-chat')).toBe('DeepSeek · deepseek-chat')
    expect(modelLabel('custom', 'my-model')).toBe('OpenAI 兼容 · my-model')
  })

  it('未知供应商类型原样透出', () => {
    expect(modelLabel('qwen', null)).toBe('qwen')
    expect(modelLabel('qwen', 'max')).toBe('qwen · max')
  })
})
