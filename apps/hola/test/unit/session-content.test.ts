/**
 * @name session-content.test.ts
 * @description 自动化测试：会话内容统一
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { ProviderItem } from '@/widgets/api/interface/providers'
import {
  formatRelativeTime,
  formatSessionTime,
  sessionModelView,
  sessionRuntimeView,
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

  it('侧栏相对时间对齐上游紧凑口径', () => {
    const now = Date.parse('2026-12-15T12:00:00.000Z')
    expect(formatRelativeTime('2026-12-15T11:59:30.000Z', now)).toBe('刚刚')
    expect(formatRelativeTime('2026-12-15T11:55:00.000Z', now)).toBe('5分钟')
    expect(formatRelativeTime('2026-12-15T10:00:00.000Z', now)).toBe('2小时')
    expect(formatRelativeTime('2026-12-12T12:00:00.000Z', now)).toBe('3天')
    expect(formatRelativeTime('2026-10-15T12:00:00.000Z', now)).toBe('2个月')
    expect(formatRelativeTime('2025-12-15T12:00:00.000Z', now)).toBe('1年')
    expect(formatRelativeTime('not-a-date', now)).toBe('—')
  })
})

describe('会话运行时标识', () => {
  it('运行中与异常使用统一文案', () => {
    expect(sessionRuntimeView('running', null)).toEqual({
      label: '运行中',
      title: '正在运行',
      tone: 'running',
    })
    expect(sessionRuntimeView('error', '模型不可用')).toEqual({
      label: '异常',
      title: '运行异常：模型不可用',
      tone: 'error',
    })
    expect(sessionRuntimeView('idle', null)).toBeNull()
    expect(sessionRuntimeView(undefined, null)).toBeNull()
  })

  it('异常没有原因时回退通用提示', () => {
    expect(sessionRuntimeView('error', null)?.title).toBe('运行异常')
  })
})
