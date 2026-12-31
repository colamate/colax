/**
 * @name login-target.test.ts
 * @description 登录页 target 落地地址校验、OAuth 记忆与跳转辅助单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  href: 'https://hola.colamuse.com/',
  assign: vi.fn(),
  storage: new Map<string, string>(),
}))

vi.stubGlobal('window', {
  get location() {
    return {
      origin: 'https://hola.colamuse.com',
      get href() {
        return state.href
      },
      get search() {
        return new URL(state.href).search
      },
      assign: state.assign,
    }
  },
  history: {
    replaceState: (_data: unknown, _title: string, url: string) => {
      state.href = new URL(url, 'https://hola.colamuse.com').href
    },
  },
  sessionStorage: {
    getItem: (key: string) => state.storage.get(key) ?? null,
    setItem: (key: string, value: string) => state.storage.set(key, value),
    removeItem: (key: string) => state.storage.delete(key),
  },
})

const {
  applyLoginTarget,
  consumeLoginTarget,
  normalizeLoginTarget,
  rememberLoginTarget,
  takeRememberedLoginTarget,
} = await import('@pages/login/lib/target')

beforeEach(() => {
  state.href = 'https://hola.colamuse.com/'
  state.assign.mockReset()
  state.storage.clear()
})

describe('normalizeLoginTarget', () => {
  it('允许站内相对路径、colamuse 子域与本机地址', () => {
    expect(normalizeLoginTarget('/profile', 'https://hola.colamuse.com')).toBe('/profile')
    expect(normalizeLoginTarget('https://hola.colamuse.com/', 'https://hola.colamuse.com')).toBe(
      'https://hola.colamuse.com/',
    )
    expect(
      normalizeLoginTarget('https://ucenter.colamuse.com/profile', 'https://hola.colamuse.com'),
    ).toBe('https://ucenter.colamuse.com/profile')
    expect(normalizeLoginTarget('http://127.0.0.1:5175/', 'http://127.0.0.1:5177')).toBe(
      'http://127.0.0.1:5175/',
    )
  })

  it('拒绝外链、协议相对 URL 与危险协议', () => {
    expect(
      normalizeLoginTarget('https://evil.example.com/', 'https://hola.colamuse.com'),
    ).toBeUndefined()
    expect(
      normalizeLoginTarget('//evil.example.com/x', 'https://hola.colamuse.com'),
    ).toBeUndefined()
    expect(normalizeLoginTarget('javascript:alert(1)', 'https://hola.colamuse.com')).toBeUndefined()
    expect(
      normalizeLoginTarget('https://hola.colamuse.com.evil.com/', 'https://hola.colamuse.com'),
    ).toBeUndefined()
    expect(normalizeLoginTarget('', 'https://hola.colamuse.com')).toBeUndefined()
  })
})

describe('target 落地与 OAuth 记忆', () => {
  it('同源绝对地址转为站内路径，跨域白名单地址整页跳转', () => {
    applyLoginTarget('https://hola.colamuse.com/')
    expect(state.href).toBe('https://hola.colamuse.com/')
    expect(state.assign).not.toHaveBeenCalled()

    applyLoginTarget('https://ucenter.colamuse.com/profile')
    expect(state.assign).toHaveBeenCalledWith('https://ucenter.colamuse.com/profile')
  })

  it('读取并清理 URL 中的 target 参数', () => {
    state.href = `https://hola.colamuse.com/?target=${encodeURIComponent('https://hola.colamuse.com/')}`
    expect(consumeLoginTarget()).toBe('https://hola.colamuse.com/')
    expect(state.href).toBe('https://hola.colamuse.com/')
  })

  it('rememberLoginTarget / takeRememberedLoginTarget 一次性消费且忽略非法值', () => {
    rememberLoginTarget('https://hola.colamuse.com/')
    expect(takeRememberedLoginTarget()).toBe('https://hola.colamuse.com/')
    expect(takeRememberedLoginTarget()).toBeUndefined()

    state.storage.set('colax.hola.login-target.v1', 'https://evil.example.com/')
    expect(takeRememberedLoginTarget()).toBeUndefined()
  })
})
