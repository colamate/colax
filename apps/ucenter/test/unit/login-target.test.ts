/**
 * @name login-target.test.ts
 * @description 登录 target 解析与 OAuth 记忆辅助单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => new Map<string, string>())

vi.stubGlobal('location', { hostname: 'ucenter.colamuse.com' })
vi.stubGlobal('window', {
  location: { hostname: 'ucenter.colamuse.com' },
  sessionStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
})

const { rememberLoginTarget, resolveLoginTarget, takeRememberedLoginTarget } =
  await import('@widget/lib/router')

beforeEach(() => {
  storage.clear()
})

describe('resolveLoginTarget', () => {
  it('接受站内路径、colamuse 子域与本机地址', () => {
    expect(resolveLoginTarget('/profile')).toBe('/profile')
    expect(resolveLoginTarget('https://hola.colamuse.com/')).toBe('https://hola.colamuse.com/')
    expect(resolveLoginTarget('http://127.0.0.1:5175/')).toBe('http://127.0.0.1:5175/')
  })

  it('拒绝外链、协议相对 URL 与危险协议并回退', () => {
    expect(resolveLoginTarget('https://evil.example.com/')).toBe('/profile')
    expect(resolveLoginTarget('//evil.example.com/x')).toBe('/profile')
    expect(resolveLoginTarget('javascript:alert(1)')).toBe('/profile')
    expect(resolveLoginTarget('https://hola.colamuse.com.evil.com/')).toBe('/profile')
  })
})

describe('OAuth target 记忆', () => {
  it('一次性消费并忽略非法值', () => {
    rememberLoginTarget('https://hola.colamuse.com/')
    expect(takeRememberedLoginTarget()).toBe('https://hola.colamuse.com/')
    expect(takeRememberedLoginTarget()).toBeUndefined()

    localStoragePlaceholder()
    expect(takeRememberedLoginTarget()).toBeUndefined()
  })
})

function localStoragePlaceholder() {
  storage.set('colax.ucenter.login-target.v1', 'https://evil.example.com/')
}
