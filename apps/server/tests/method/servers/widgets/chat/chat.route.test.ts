/**
 * @name chat.route.test.ts
 * @description 自动化测试：chatRouteKey
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { chatRouteKey, type ChatRoute } from '../../../../../src/servers/widgets/chat/chat.route.js'

function route(overrides: Partial<ChatRoute> = {}): ChatRoute {
  return {
    provider: 'colax-user',
    model: 'm',
    models: [{ id: 'm', contextWindow: null, maxOutput: null }],
    baseUrl: 'https://gateway.example/v1',
    apiKeyEnv: 'COLAX_PROVIDER_KEY',
    apiKey: 'k',
    compat: null,
    contextWindow: 131_072,
    maxOutput: null,
    reasoning: false,
    reasoningEffort: null,
    kind: 'custom',
    ...overrides,
  }
}

describe('chatRouteKey', () => {
  it('接线协议变化时指纹变化，运行时才会重建', () => {
    const left = chatRouteKey(route({ kind: 'custom' }))
    const right = chatRouteKey(route({ kind: 'anthropic' }))
    expect(left).not.toBe(right)
  })

  it('目录变化时指纹变化，运行时才会重建', () => {
    const left = chatRouteKey(route())
    const right = chatRouteKey(
      route({ models: [{ id: 'm2', contextWindow: null, maxOutput: null }] }),
    )
    expect(left).not.toBe(right)
  })

  it('会话模型变化时指纹变化，运行时才会重建', () => {
    const left = chatRouteKey(route({ model: 'deepseek-v4.1-flash' }))
    const right = chatRouteKey(route({ model: 'hy4' }))
    expect(left).not.toBe(right)
  })

  it('推理等级变化时指纹变化', () => {
    const left = chatRouteKey(route({ reasoningEffort: null }))
    const right = chatRouteKey(route({ reasoningEffort: 'high' }))
    expect(left).not.toBe(right)
  })

  it('同类型同参数指纹稳定', () => {
    expect(chatRouteKey(route())).toBe(chatRouteKey(route()))
  })
})
