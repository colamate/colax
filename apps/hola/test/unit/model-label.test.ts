/**
 * @name model-label.test.ts
 * @description 自动化测试：模型标签
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { ProviderItem } from '@/widgets/api/interface/providers'
import {
  pickDefaultProvider,
  resolveModelLabel,
  UNCONFIGURED_MODEL_LABEL,
  modelLabel,
} from '@/widgets/lib/model-label'

function provider(overrides: Partial<ProviderItem> = {}): ProviderItem {
  return {
    id: 'p1',
    kind: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    contextWindow: 131_072,
    maxOutput: null,
    reasoning: false,
    apiKeyEnv: null,
    vendorId: null,
    compat: null,
    models: [],
    priority: 0,
    isDefault: false,
    enabled: true,
    hasApiKey: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('模型标签', () => {
  it('无供应商时如实显示未配置', () => {
    expect(modelLabel(null, null)).toBe(UNCONFIGURED_MODEL_LABEL)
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

describe('默认模型解析', () => {
  it('没有启用供应商时返回未配置', () => {
    expect(resolveModelLabel([], null, null)).toBe(UNCONFIGURED_MODEL_LABEL)
    expect(resolveModelLabel([provider({ enabled: false })], null, null)).toBe(
      UNCONFIGURED_MODEL_LABEL,
    )
  })

  it('未绑定时展示默认供应商的真实模型', () => {
    expect(resolveModelLabel([provider()], null, null)).toBe('DeepSeek · deepseek-chat')
  })

  it('显式供应商未指定模型时使用该供应商默认模型', () => {
    expect(resolveModelLabel([provider()], 'deepseek', null)).toBe('DeepSeek · deepseek-chat')
  })

  it('显式模型优先于供应商默认模型', () => {
    expect(resolveModelLabel([provider()], 'deepseek', 'deepseek-reasoner')).toBe(
      'DeepSeek · deepseek-reasoner',
    )
  })

  it('默认供应商按 isDefault、priority、更新时间排序', () => {
    const older = provider({ id: 'a', isDefault: false, priority: 10, model: 'older' })
    const explicit = provider({ id: 'b', isDefault: true, priority: 0, model: 'explicit' })
    const newer = provider({
      id: 'c',
      priority: 10,
      model: 'newer',
      updatedAt: '2026-02-01T00:00:00.000Z',
    })

    expect(pickDefaultProvider([older, explicit, newer])?.id).toBe('b')
    expect(pickDefaultProvider([older, newer])?.id).toBe('c')
  })
})
