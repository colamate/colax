/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import type { ProviderItem } from '@/widgets/api/interface/providers'
import {
  formatSessionTime,
  sessionModelView,
  sessionStatusView,
  sessionSubtitle,
} from '@/pages/sessions/lib/session-content'

function provider(overrides: Partial<ProviderItem> = {}): ProviderItem {
  return {
    id: 'p1',
    kind: 'openai',
    label: 'OpenCode',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    contextWindow: 128_000,
    maxOutput: null,
    reasoning: false,
    apiKeyEnv: null,
    compat: null,
    models: [],
    priority: 0,
    isDefault: true,
    enabled: true,
    hasApiKey: true,
    vendorId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('会话内容统一', () => {
  it('状态文案与色调一致', () => {
    expect(sessionStatusView('active')).toEqual({ label: '进行中', variant: 'success' })
    expect(sessionStatusView('archived')).toEqual({ label: '已归档', variant: 'outline' })
  })

  it('未绑定时回落到默认供应商的真实模型', () => {
    expect(sessionModelView({ providerKind: null, model: null }, [provider()])).toEqual({
      providerLabel: 'OpenCode',
      modelLabel: 'gpt-4o-mini',
      combined: 'OpenCode · gpt-4o-mini',
      isDefault: true,
    })
  })

  it('显式供应商与模型优先', () => {
    const view = sessionModelView({ providerKind: 'deepseek', model: 'deepseek-reasoner' }, [
      provider(),
      provider({
        id: 'p2',
        kind: 'deepseek',
        label: 'DeepSeek 官方',
        model: 'deepseek-chat',
        isDefault: false,
      }),
    ])
    expect(view.providerLabel).toBe('DeepSeek 官方')
    expect(view.modelLabel).toBe('deepseek-reasoner')
    expect(view.combined).toBe('DeepSeek 官方 · deepseek-reasoner')
    expect(view.isDefault).toBe(false)
  })

  it('没有供应商时如实显示未配置', () => {
    expect(sessionModelView({ providerKind: null, model: null }, [])).toMatchObject({
      providerLabel: '默认供应商',
      modelLabel: '未配置模型',
      combined: '未配置模型',
      isDefault: true,
    })
  })

  it('副标题统一为 项目 · 模型', () => {
    expect(sessionSubtitle({ providerKind: null, model: null }, [provider()], 'ColaX')).toBe(
      'ColaX · OpenCode · gpt-4o-mini',
    )
    expect(sessionSubtitle({ providerKind: null, model: null }, [], null)).toBe(
      '默认工作区 · 未配置模型',
    )
  })

  it('时间格式统一为月/日 时:分', () => {
    expect(formatSessionTime('2026-12-14T20:57:00+08:00')).toMatch(/\d{2}\/\d{2}.*\d{2}:\d{2}/)
    expect(formatSessionTime('not-a-date')).toBe('—')
  })
})
