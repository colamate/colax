/**
 * @name scene.test.ts
 * @description 自动化测试：四场景定义、持久化与模版变量替换。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  DEFAULT_SCENE,
  isScene,
  isTemplateReady,
  readScene,
  renderTemplatePrompt,
  SCENE_IDS,
  SCENES,
  SCENE_STORAGE_KEY,
  writeScene,
  type SceneStorage,
} from '@pages/sessions/lib/scene'

function memoryStorage(initial: Record<string, string> = {}): SceneStorage & {
  values: Record<string, string>
} {
  const values = { ...initial }
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value
    },
  }
}

describe('四场景基础定义', () => {
  it('四个场景顺序、中文标签与默认场景固定', () => {
    expect(SCENE_IDS).toEqual(['dev', 'work', 'study', 'fun'])
    expect(SCENES.map((item) => [item.id, item.label])).toEqual([
      ['dev', '开发'],
      ['work', '工作'],
      ['study', '学习'],
      ['fun', '娱乐'],
    ])
    expect(DEFAULT_SCENE).toBe('dev')
    expect(SCENE_STORAGE_KEY).toBe('colax.hola.scene.v1')
  })

  it('仅接受合法场景标识', () => {
    expect(isScene('dev')).toBe(true)
    expect(isScene('fun')).toBe(true)
    expect(isScene('unknown')).toBe(false)
    expect(isScene(null)).toBe(false)
    expect(isScene(1)).toBe(false)
  })
})

describe('场景持久化', () => {
  it('写入后读取同一场景', () => {
    const storage = memoryStorage()
    expect(readScene(storage)).toBe(DEFAULT_SCENE)
    expect(writeScene('study', storage)).toBe('study')
    expect(storage.values[SCENE_STORAGE_KEY]).toBe('study')
    expect(readScene(storage)).toBe('study')
  })

  it('非法或损坏值回退默认场景，存储异常不影响读取', () => {
    const invalid = memoryStorage({ [SCENE_STORAGE_KEY]: 'vibe' })
    expect(readScene(invalid)).toBe(DEFAULT_SCENE)
    expect(readScene(null)).toBe(DEFAULT_SCENE)
    const broken: SceneStorage = {
      getItem: () => {
        throw new Error('storage blocked')
      },
      setItem: () => {
        throw new Error('storage blocked')
      },
    }
    expect(readScene(broken)).toBe(DEFAULT_SCENE)
    expect(writeScene('work', broken)).toBe('work')
  })
})

describe('模版变量替换', () => {
  it('替换中文变量并保留未提供的占位符', () => {
    expect(
      renderTemplatePrompt('请针对 {{目标}} 排查：{{上下文}}，参考 {{未知}}', {
        目标: '登录 500',
        上下文: 'server.log',
      }),
    ).toBe('请针对 登录 500 排查：server.log，参考 {{未知}}')
  })

  it('同名占位符全部替换且支持首尾空格与原型外键名', () => {
    expect(
      renderTemplatePrompt('{{ 主题 }} 与 {{主题}}，重复 {{主题}}', {
        主题: 'AI 安全',
      }),
    ).toBe('AI 安全 与 AI 安全，重复 AI 安全')
    expect(renderTemplatePrompt('{{toString}}', {})).toBe('{{toString}}')
  })

  it('空字符串按已提供值替换，不影响格式校验', () => {
    expect(renderTemplatePrompt('A={{a}} B={{b}}', { a: '', b: 'ok' })).toBe('A= B=ok')
    expect(isTemplateReady(['目标', '上下文'], { 目标: '报错', 上下文: ' ' })).toBe(false)
    expect(isTemplateReady(['目标', '上下文'], { 目标: '报错', 上下文: '日志' })).toBe(true)
  })
})
