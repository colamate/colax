/**
 * @name router.test.ts
 * @description 自动化测试：joinRoutePath
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import Fastify from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'

import {
  API_ROUTES,
  defineRouteGroup,
  joinRoutePath,
  mountRouteGroup,
} from '../../../../src/servers/biz/router.js'

let app: ReturnType<typeof Fastify> | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

describe('joinRoutePath', () => {
  it('拼接前缀与子路径并消除多余斜杠', () => {
    expect(joinRoutePath('/auth', '/login')).toBe('/auth/login')
    expect(joinRoutePath('/auth/', 'login/')).toBe('/auth/login')
    expect(joinRoutePath('/', '/me')).toBe('/me')
  })

  it('根路由保留前缀本身', () => {
    expect(joinRoutePath('/openbot/providers', '/')).toBe('/openbot/providers')
    expect(joinRoutePath('', '/')).toBe('/')
  })
})

describe('defineRouteGroup', () => {
  it('同时提供相对路径与完整路径', () => {
    const group = defineRouteGroup('/openbot/chat', { commands: '/commands' })

    expect(group.prefix).toBe('/openbot/chat')
    expect(group.path.commands).toBe('/commands')
    expect(group.full.commands).toBe('/openbot/chat/commands')
  })

  it('拒绝不以斜杠开头的前缀', () => {
    expect(() => defineRouteGroup('auth', { login: '/login' })).toThrow(
      'Route prefix must start with "/"',
    )
  })
})

describe('API_ROUTES', () => {
  it('集中暴露完整 API 路径', () => {
    expect(API_ROUTES.chat.full.commands).toBe('/openbot/chat/commands')
    expect(API_ROUTES.sessions.full.byId).toBe('/sessions/:id')
    expect(API_ROUTES.manager.full.userStatus).toBe('/manager/users/:id/status')
    expect(API_ROUTES.health.full.healthz).toBe('/healthz')
  })

  it('所有完整路径以 / 开头且互不重复', () => {
    const all = Object.values(API_ROUTES).flatMap((group) => Object.values(group.full))

    expect(all.every((path) => path.startsWith('/'))).toBe(true)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('mountRouteGroup', () => {
  it('按路由组前缀挂载插件处理器', async () => {
    app = Fastify()
    await mountRouteGroup(app, API_ROUTES.chat, async (instance) => {
      instance.get(API_ROUTES.chat.path.commands, async () => ({ commands: [] }))
    })

    const response = await app.inject({ method: 'GET', url: '/openbot/chat/commands' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ commands: [] })
  })

  it('空前缀组直接挂在根路径', async () => {
    app = Fastify()
    await mountRouteGroup(app, API_ROUTES.account, async (instance) => {
      instance.get(API_ROUTES.account.path.me, async () => ({ ok: true }))
    })

    const response = await app.inject({ method: 'GET', url: '/me' })

    expect(response.statusCode).toBe(200)
  })
})
