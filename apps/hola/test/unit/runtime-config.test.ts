/**
 * @name runtime-config.test.ts
 * @description 桌面运行时配置：地址校验、云/本地模式持久化与变更订阅。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  availableDesktopModes,
  normalizeBaseUrl,
  readDesktopRuntimeConfig,
  RUNTIME_CONFIG_EVENT,
  RUNTIME_CONFIG_KEY,
  subscribeRuntimeConfig,
  writeDesktopRuntimeConfig,
} from '@widget/platform/runtime-config'

class MemoryStorage {
  private readonly data = new Map<string, string>()

  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }

  clear(): void {
    this.data.clear()
  }
}

const storage = new MemoryStorage()
const listeners = new Map<string, Set<EventListener>>()
const fakeWindow = {
  localStorage: storage,
  addEventListener(type: string, listener: EventListener): void {
    const set = listeners.get(type) ?? new Set<EventListener>()
    set.add(listener)
    listeners.set(type, set)
  },
  removeEventListener(type: string, listener: EventListener): void {
    listeners.get(type)?.delete(listener)
  },
  dispatchEvent(event: Event): boolean {
    const detail = (event as CustomEvent).detail
    for (const listener of listeners.get(event.type) ?? []) {
      listener(new CustomEvent(event.type, { detail }))
    }
    return true
  },
}

describe('desktop runtime config', () => {
  beforeEach(() => {
    storage.clear()
    listeners.clear()
    globalThis.window = fakeWindow as unknown as Window & typeof globalThis
  })

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window')
  })

  it('limits the online desktop edition to cloud mode', () => {
    expect(availableDesktopModes(false)).toEqual(['cloud', 'local'])
    expect(availableDesktopModes(true)).toEqual(['cloud'])
  })

  it('normalizes valid http(s) base URLs and rejects unsafe values', () => {
    expect(normalizeBaseUrl(' https://hola.example.com/ ')).toBe('https://hola.example.com')
    expect(normalizeBaseUrl('http://127.0.0.1:3000/api/')).toBe('http://127.0.0.1:3000/api')
    expect(normalizeBaseUrl('ftp://hola.example.com')).toBeUndefined()
    expect(normalizeBaseUrl('https://user:pass@hola.example.com')).toBeUndefined()
    expect(normalizeBaseUrl('not-a-url')).toBeUndefined()
  })

  it('persists mode and cloud address and falls back safely on corrupted data', () => {
    const written = writeDesktopRuntimeConfig({
      initialized: true,
      mode: 'local',
      cloudApiBase: 'https://cloud.example.com/',
      localApiBase: 'http://127.0.0.1:41234',
    })
    expect(written.mode).toBe('local')
    expect(written.cloudApiBase).toBe('https://cloud.example.com')
    expect(JSON.parse(storage.getItem(RUNTIME_CONFIG_KEY) ?? '{}')).toEqual(written)
    expect(readDesktopRuntimeConfig()).toEqual(written)

    storage.setItem(RUNTIME_CONFIG_KEY, '{broken')
    const fallback = readDesktopRuntimeConfig()
    expect(fallback.mode).toBe('cloud')
    expect(fallback.initialized).toBe(false)
  })

  it('notifies subscribers on configuration changes', () => {
    const received: string[] = []
    const unsubscribe = subscribeRuntimeConfig((config) => received.push(config.mode))
    writeDesktopRuntimeConfig({ initialized: true, mode: 'local' })
    writeDesktopRuntimeConfig({ cloudApiBase: 'https://next.example.com' })
    unsubscribe()
    writeDesktopRuntimeConfig({ mode: 'cloud' })
    expect(received).toEqual(['local', 'local'])
    expect(listeners.get(RUNTIME_CONFIG_EVENT)?.size ?? 0).toBe(0)
  })
})
