/**
 * @name model-readiness.test.ts
 * @description 自动化测试：resolveModelReadiness
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * v0.21.2 · AC-01 无模型拦截 / P0-1 模型 readiness
 *
 * 诚实原则：账号没有「已启用且带密钥来源」的供应商时，界面必须停在「需配置」，
 * 不能显示默认模型、更不能允许发送；只有服务端可能提供环境变量密钥（apiKeyEnv）
 * 或已保存密钥（hasApiKey）时才算 ready。
 */
import { describe, expect, it, vi } from 'vitest'

import type { ProviderItem } from '@/widgets/api/interface/providers'
import {
  canSendMessage,
  resolveModelReadiness,
  sendChatWhenReady,
} from '@/widgets/lib/model-readiness'

function provider(overrides: Partial<ProviderItem> = {}): ProviderItem {
  return {
    id: 'p1',
    kind: 'deepseek',
    label: 'DeepSeek',
    baseUrl: null,
    model: 'deepseek-v4',
    contextWindow: null,
    maxOutput: null,
    reasoning: false,
    apiKeyEnv: null,
    vendorId: null,
    compat: null,
    models: [],
    priority: 0,
    isDefault: true,
    enabled: true,
    hasApiKey: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('resolveModelReadiness', () => {
  it('账号没有任何供应商时是「需配置」，不能伪造可用模型', () => {
    const readiness = resolveModelReadiness([])
    expect(readiness.state, '空供应商列表必须是需配置状态').toBe('unconfigured')
    expect(readiness.label).toBe('未配置模型')
    expect(readiness.actionLabel, '需配置状态必须给出可点击的配置入口文案').toBe('配置模型')
  })

  it('供应商全部停用时不进入可发送状态', () => {
    const readiness = resolveModelReadiness([
      provider({ enabled: false }),
      provider({ id: 'p2', enabled: false, isDefault: false }),
    ])
    expect(readiness.state, '全部停用的供应商不能算可用').toBe('unconfigured')
  })

  it('启用但没有保存密钥、也没有环境变量来源时仍需配置', () => {
    const readiness = resolveModelReadiness([provider({ hasApiKey: false, apiKeyEnv: null })])
    expect(readiness.state, '既无密钥又无 apiKeyEnv 的供应商不可发送').toBe('unconfigured')
  })

  it('已保存密钥的启用供应商为 ready，并展示真实供应商与模型名', () => {
    const readiness = resolveModelReadiness([provider()])
    expect(readiness.state).toBe('ready')
    expect(readiness.label).toBe('DeepSeek · deepseek-v4')
    expect(readiness.actionLabel).toBeNull()
  })

  it('密钥由服务端环境变量提供（apiKeyEnv）时也算 ready', () => {
    const readiness = resolveModelReadiness([
      provider({ hasApiKey: false, apiKeyEnv: 'DEEPSEEK_API_KEY' }),
    ])
    expect(readiness.state, 'apiKeyEnv 表示服务端可能持有密钥，应视为已配置').toBe('ready')
  })

  it('供应商未指定默认模型时取模型目录里第一个启用项', () => {
    const readiness = resolveModelReadiness([
      provider({
        model: null,
        models: [
          {
            id: 'm0',
            model: 'deepseek-chat',
            position: 0,
            contextWindow: null,
            maxOutput: null,
            inputPrice: null,
            outputPrice: null,
            enabled: false,
            modalities: ['text'],
            reasoningEfforts: null,
          },
          {
            id: 'm1',
            model: 'deepseek-v4-flash',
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
    ])
    expect(readiness.state).toBe('ready')
    expect(readiness.label).toContain('deepseek-v4-flash')
  })

  it('启用但既无默认模型也无启用模型条目时仍需配置', () => {
    const readiness = resolveModelReadiness([provider({ model: null, models: [] })])
    expect(readiness.state, '没有可路由的模型时不能算 ready').toBe('unconfigured')
  })
})

describe('canSendMessage', () => {
  it('需配置时不允许发送，即使输入非空', () => {
    expect(canSendMessage(resolveModelReadiness([]), '你好', false)).toBe(false)
  })

  it('ready 时空白输入或生成中仍不允许发送', () => {
    const ready = resolveModelReadiness([provider()])
    expect(canSendMessage(ready, '   ', false)).toBe(false)
    expect(canSendMessage(ready, '你好', true)).toBe(false)
    expect(canSendMessage(ready, '你好', false)).toBe(true)
  })
})

describe('sendChatWhenReady 发送门禁', () => {
  it('需配置时不发起聊天请求，返回可读原因', async () => {
    const send = vi.fn(async () => 'sent')
    const result = await sendChatWhenReady({
      readiness: resolveModelReadiness([]),
      text: '你好',
      streaming: false,
      send,
    })
    expect(send, '模型未配置时不得发起聊天请求').not.toHaveBeenCalled()
    expect(result.sent).toBe(false)
    expect(result.reason, '拦截原因应为中文，引导用户去配置模型').toMatch(/配置/)
  })

  it('ready 时正常发起一次请求', async () => {
    const send = vi.fn(async () => 'ok')
    const result = await sendChatWhenReady({
      readiness: resolveModelReadiness([provider()]),
      text: '你好',
      streaming: false,
      send,
    })
    expect(send).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ sent: true, result: 'ok' })
  })
})
