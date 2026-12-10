/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import type { ProviderItem } from '@/widgets/api/interface/providers'
import {
  expandModelChoices,
  normalizeModelList,
  parseCompatJson,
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
        models: [
          { id: 'a', model: 'm1', position: 0 },
          { id: 'b', model: 'm2', position: 1 },
        ],
      }),
      provider({ id: 'p2', label: '旧', enabled: false, models: [] }),
    ])
    expect(choices).toEqual([
      { id: 'p1:m1', label: '网关 · m1', kind: 'custom', model: 'm1' },
      { id: 'p1:m2', label: '网关 · m2', kind: 'custom', model: 'm2' },
    ])
  })

  it('目录为空回退单模型，避免老数据消失', () => {
    expect(expandModelChoices([provider({ id: 'p1', label: '旧', model: 'm0' })])).toEqual([
      { id: 'p1:m0', label: '旧 · m0', kind: 'custom', model: 'm0' },
    ])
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
