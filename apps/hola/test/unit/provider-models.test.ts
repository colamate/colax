/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import type { ProviderItem } from '@/widgets/api/interface/providers'
import {
  collectNewModelIds,
  describeDetectResult,
  describeModelChoice,
  expandModelChoices,
  formatContextWindow,
  formatModelPrice,
  normalizeModelList,
  parseCompatJson,
  parseOptionalPrice,
} from '@/pages/sessions/lib/provider-models'

function provider(overrides: Partial<ProviderItem> = {}): ProviderItem {
  return {
    id: 'p1',
    kind: 'custom',
    label: '网关',
    baseUrl: 'https://gateway.example/v1',
    model: 'm0',
    contextWindow: null,
    maxOutput: null,
    reasoning: false,
    apiKeyEnv: null,
    vendorId: null,
    compat: null,
    models: [],
    priority: 0,
    isDefault: false,
    enabled: true,
    hasApiKey: false,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  }
}

describe('expandModelChoices', () => {
  it('一供应商多模型展开为多行，停用供应商跳过', () => {
    const choices = expandModelChoices([
      provider({
        id: 'p1',
        label: '网关',
        kind: 'custom',
        contextWindow: 131072,
        models: [
          {
            id: 'a',
            model: 'm1',
            position: 0,
            contextWindow: 262144,
            maxOutput: null,
            inputPrice: 2.5,
            outputPrice: 10,
            enabled: true,
            modalities: ['text', 'image'],
            reasoningEfforts: ['low', 'high'],
          },
          {
            id: 'b',
            model: 'm2',
            position: 1,
            contextWindow: null,
            maxOutput: null,
            inputPrice: null,
            outputPrice: null,
            enabled: true,
            modalities: ['text'],
            reasoningEfforts: null,
          },
        ],
      }),
      provider({ id: 'p2', label: '旧', enabled: false, models: [] }),
    ])
    expect(choices).toEqual([
      {
        id: 'p1:m1',
        label: '网关 · m1',
        kind: 'custom',
        model: 'm1',
        contextWindow: 262144,
        maxOutput: null,
        inputPrice: 2.5,
        outputPrice: 10,
        reasoningEfforts: ['low', 'high'],
        reasoning: false,
        modalities: ['text', 'image'],
      },
      {
        id: 'p1:m2',
        label: '网关 · m2',
        kind: 'custom',
        model: 'm2',
        contextWindow: 131072,
        maxOutput: null,
        inputPrice: null,
        outputPrice: null,
        reasoningEfforts: null,
        reasoning: false,
        modalities: ['text'],
      },
    ])
    expect(describeModelChoice(choices[0]!)).toBe('推理 low/high · 上下文 256K')
    expect(describeModelChoice(choices[1]!)).toBe('上下文 128K')
  })

  it('目录为空回退单模型，避免老数据消失', () => {
    expect(expandModelChoices([provider({ id: 'p1', label: '旧', model: 'm0' })])).toEqual([
      {
        id: 'p1:m0',
        label: '旧 · m0',
        kind: 'custom',
        model: 'm0',
        contextWindow: null,
        maxOutput: null,
        inputPrice: null,
        outputPrice: null,
        reasoningEfforts: null,
        reasoning: false,
        modalities: ['text'],
      },
    ])
  })

  it('停用模型不进入选择器，输入类型随选项透出', () => {
    const base = {
      position: 0,
      contextWindow: null,
      maxOutput: null,
      inputPrice: null,
      outputPrice: null,
      reasoningEfforts: null,
    }
    const choices = expandModelChoices([
      provider({
        models: [
          { ...base, id: 'a', model: 'on', enabled: true, modalities: ['text', 'image'] },
          { ...base, id: 'b', model: 'off', enabled: false, modalities: ['text'] },
        ],
      }),
    ])
    expect(choices).toHaveLength(1)
    expect(choices[0]).toMatchObject({ model: 'on', modalities: ['text', 'image'] })
  })

  it('无可展示元数据时返回 null', () => {
    expect(
      describeModelChoice({ contextWindow: null, reasoningEfforts: null, reasoning: false }),
    ).toBeNull()
  })
})

describe('formatContextWindow', () => {
  it('缩写大数字，无效值返回空', () => {
    expect(formatContextWindow(131072)).toBe('128K')
    expect(formatContextWindow(1048576)).toBe('1M')
    expect(formatContextWindow(2000000)).toBe('1953K')
    expect(formatContextWindow(null)).toBe('')
    expect(formatContextWindow(-1)).toBe('')
  })
})

describe('parseCompatJson', () => {
  it('空输入视为未配置', () => {
    expect(parseCompatJson('  ')).toEqual({ compat: null })
  })

  it('未知开关被拒绝并列出允许项', () => {
    const result = parseCompatJson('{"nope": true}')
    expect(result.error).toContain('nope')
  })

  it('合法开关通过', () => {
    expect(
      parseCompatJson('{"maxTokensField": "max_tokens", "supportsDeveloperRole": false}'),
    ).toEqual({
      compat: { maxTokensField: 'max_tokens', supportsDeveloperRole: false },
    })
  })
})

describe('normalizeModelList', () => {
  it('按行切分去空去重保序', () => {
    expect(normalizeModelList('m1\n\n m2 \nm1\n')).toEqual(['m1', 'm2'])
  })
})

describe('模型探测结果', () => {
  it('只返回目录中不存在的模型并保持顺序', () => {
    expect(
      collectNewModelIds([{ model: 'm1' }, { model: 'm2' }], ['m2', 'm3', 'm1', 'm4']),
    ).toEqual(['m3', 'm4'])
  })

  it('检测文案区分新增与已是最新', () => {
    expect(describeDetectResult(37, 34)).toBe('检测成功：发现 37 个模型，新增 34 个')
    expect(describeDetectResult(5, 0)).toBe('检测成功：发现 5 个模型，目录已是最新')
  })
})

describe('模型价格', () => {
  it('格式化未设置、免费与小数金额', () => {
    expect(formatModelPrice(null)).toBe('未设置')
    expect(formatModelPrice(undefined)).toBe('未设置')
    expect(formatModelPrice(0)).toBe('免费')
    expect(formatModelPrice(2.5)).toBe('$2.50')
    expect(formatModelPrice(0.15)).toBe('$0.15')
    expect(formatModelPrice(0.1195)).toBe('$0.1195')
  })

  it('空输入返回 null，负数与非法值被拒绝', () => {
    expect(parseOptionalPrice('')).toBeNull()
    expect(parseOptionalPrice(' 0 ')).toBe(0)
    expect(parseOptionalPrice('1.25')).toBe(1.25)
    expect(parseOptionalPrice('-1')).toBeNull()
    expect(parseOptionalPrice('abc')).toBeNull()
  })
})
