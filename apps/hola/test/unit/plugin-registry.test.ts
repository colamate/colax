/**
 * @name plugin-registry.test.ts
 * @description 自动化测试：PluginRegistry
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it, vi } from 'vitest'
import { Blocks, Copy } from 'lucide-react'

import { PluginRegistry } from '@widget/plugins'
import { createSessionPluginRegistry } from '@pages/sessions/plugins'

const icon = Blocks

describe('PluginRegistry', () => {
  it('按 order、priority 与注册顺序返回贡献点条目', () => {
    const registry = new PluginRegistry()
    registry.activate({
      id: 'p1',
      activate(context) {
        context.register('sidebar.panel', {
          point: 'sidebar.panel',
          id: 'late',
          icon,
          label: 'B',
          action: 'assets',
          order: 200,
        })
        context.register('sidebar.panel', {
          point: 'sidebar.panel',
          id: 'early',
          icon,
          label: 'A',
          action: 'assets',
          order: 100,
          priority: 2,
        })
      },
    })
    registry.activate({
      id: 'p2',
      activate(context) {
        context.register('sidebar.panel', {
          point: 'sidebar.panel',
          id: 'early-tie',
          icon,
          label: 'C',
          action: 'assets',
          order: 100,
          priority: 1,
        })
      },
    })
    expect(registry.getContributions('sidebar.panel').map((item) => item.id)).toEqual([
      'early-tie',
      'early',
      'late',
    ])
  })

  it('内容未变化时快照引用稳定，变化后通过订阅通知刷新', () => {
    const registry = new PluginRegistry()
    const before = registry.getContributions('command')
    expect(registry.getContributions('command')).toBe(before)
    const listener = vi.fn()
    const unsubscribe = registry.subscribe(listener)
    registry.activate({
      id: 'commands',
      activate(context) {
        context.register('command', {
          point: 'command',
          id: 'plan',
          name: 'plan',
          aliases: [],
          description: '计划模式',
          kind: 'execute',
          order: 10,
        })
      },
    })
    expect(listener).toHaveBeenCalled()
    const after = registry.getContributions('command')
    expect(after).not.toBe(before)
    expect(after.map((item) => item.id)).toEqual(['plan'])
    unsubscribe()
  })

  it('激活失败时回滚已注册条目并隔离错误，不影响其他插件', () => {
    const registry = new PluginRegistry()
    const ok = registry.activate({
      id: 'ok',
      activate(context) {
        context.register('context.menu.message', {
          point: 'context.menu.message',
          id: 'copy',
          label: '复制',
          icon: Copy,
          action: 'copy',
        })
      },
    })
    const bad = registry.activate({
      id: 'bad',
      activate(context) {
        context.register('context.menu.message', {
          point: 'context.menu.message',
          id: 'copy',
          label: '重复',
          icon: Copy,
          action: 'copy',
        })
      },
    })
    expect(ok).toBe(true)
    expect(bad).toBe(false)
    expect(registry.errors()).toEqual([
      { pluginId: 'bad', message: '贡献点 context.menu.message 已存在 id：copy' },
    ])
    expect(registry.getContributions('context.menu.message')).toHaveLength(1)
    expect(registry.activePluginIds()).toEqual(['ok'])
  })

  it('停用插件会移除贡献并执行清理函数', () => {
    const registry = new PluginRegistry()
    const cleanup = vi.fn()
    registry.activate({
      id: 'temp',
      activate(context) {
        context.register('sidebar.panel', {
          point: 'sidebar.panel',
          id: 'temp-panel',
          icon,
          label: '临时',
          action: 'assets',
        })
        return cleanup
      },
    })
    expect(registry.dispose('temp')).toBe(true)
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(registry.getContributions('sidebar.panel')).toHaveLength(0)
    expect(registry.dispose('temp')).toBe(false)
  })
})

describe('会话内置插件', () => {
  it('注册全部既有设置分区、命令、侧栏入口与消息菜单', () => {
    const registry = createSessionPluginRegistry()
    expect(registry.errors()).toEqual([])
    expect(registry.getContributions('settings.section').map((item) => item.id)).toEqual([
      'general',
      'account',
      'appearance',
      'capabilities',
      'providers',
      'models',
      'extensions',
      'automations',
      'webcli',
      'programs',
      'about',
    ])
    expect(registry.getContributions('command').map((item) => item.name)).toEqual([
      'model',
      'goal',
      'plan',
      'feedback',
      'compact',
      'permission',
      'export',
    ])
    expect(registry.getContributions('sidebar.panel').map((item) => item.id)).toEqual([
      'extensions',
      'ai-products',
    ])
    expect(registry.getContributions('context.menu.message').map((item) => item.action)).toEqual([
      'copy',
      'quote',
    ])
  })
})
