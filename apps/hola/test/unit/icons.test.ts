/**
 * @name icons.test.ts
 * @description 自动化测试：字库注册表
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { ALL_ICON_NAMES, ICON_CATEGORIES, ICONS, iconCategoryOf } from '@/widgets/icons/registry'

/**
 * 字库注册表契约：名到组件唯一映射、分类划分无遗漏无重复，
 * 且覆盖全仓当前直引的所有 lucide 图标（迁移完成前不得出现“库里没有的图”）。
 */

/** 全仓当前直引的 lucide 图标在此库中必须有对应名（存量迁移的底线）。 */
const LEGACY_REQUIRED = [
  'file',
  'file-text',
  'file-write',
  'file-diff',
  'folder',
  'folder-open',
  'image',
  'link',
  'paperclip',
  'inbox',
  'plus',
  'pencil',
  'trash',
  'copy',
  'check',
  'x',
  'search',
  'refresh',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'more',
  'eye',
  'eye-off',
  'settings',
  'settings-sliders',
  'sliders',
  'archive',
  'restore',
  'arrow-up',
  'arrow-up-right',
  'stop',
  'rows',
  'timer',
  'radar',
  'logout',
  'loading',
  'success',
  'error',
  'info',
  'help',
  'sparkles',
  'bot',
  'user',
  'user-round',
  'blocks',
  'nav-menu',
  'nav-panel',
  'nav-chat',
  'nav-trajectory',
  'service-chat',
  'service-reasoning',
  'tool-read',
  'tool-search',
  'tool-write',
  'tool-edit',
  'tool-commands',
  'tool-code',
  'tool-web',
  'tool-subagents',
  'tool-plan',
  'tool-questions',
  'tool-default',
] as const

describe('字库注册表', () => {
  it('每个图标名都能解析到可用组件', () => {
    expect(ALL_ICON_NAMES.length).toBeGreaterThan(80)
    for (const name of ALL_ICON_NAMES) {
      const Cmp = ICONS[name]
      expect(Cmp, name).toBeDefined()
      expect(['function', 'object'].includes(typeof Cmp), name).toBe(true)
    }
  })

  it('分类划分恰好覆盖注册表：无遗漏、无重复、无野名', () => {
    const listed = Object.values(ICON_CATEGORIES).flat()
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed].slice().sort()).toEqual([...ALL_ICON_NAMES].slice().sort())
    for (const name of ALL_ICON_NAMES) {
      expect(iconCategoryOf(name)).not.toBeNull()
    }
  })

  it('覆盖全仓存量直引的所有图标', () => {
    for (const name of LEGACY_REQUIRED) {
      expect(ICONS[name], name).toBeDefined()
    }
  })
})
