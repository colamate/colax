/**
 * @name session-row-layout.test.ts
 * @description 自动化测试：会话行归档徽标、尾部操作与长标题不重叠。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { SESSION_ROW_ACTIONS } from '@pages/sessions/plugins/sidebar'

const HERE = dirname(fileURLToPath(import.meta.url))
const COMPONENTS = join(HERE, '../../src/pages/sessions/components')

const source = readFileSync(join(COMPONENTS, 'SessionRow.tsx'), 'utf8')
const css = readFileSync(join(COMPONENTS, 'SessionRow.module.css'), 'utf8')

describe('会话行归档状态与尾部操作', () => {
  it('悬停或键盘聚焦时隐藏已归档徽标', () => {
    expect(css).toMatch(/\.row:hover \.archivedBadge[\s\S]*?display:\s*none/s)
    expect(css).toMatch(/\.row:has\(button:focus-visible\) \.archivedBadge[\s\S]*?display:\s*none/s)
  })

  it('触屏设备操作区常显时同样隐藏徽标', () => {
    expect(css).toMatch(/@media \(hover: none\)[\s\S]*?\.archivedBadge[\s\S]*?display:\s*none/s)
  })

  it('归档/取消归档动作唯一归属会话行更多菜单', () => {
    const archive = SESSION_ROW_ACTIONS.find((item) => item.id === 'archive')
    const unarchive = SESSION_ROW_ACTIONS.find((item) => item.id === 'unarchive')
    expect(archive?.label).toBe('归档会话')
    expect(unarchive?.label).toBe('取消归档')
    expect(source).not.toContain('归档会话')
    expect(source).not.toContain('取消归档')
  })

  it('长标题在悬停操作按钮时收缩并渐隐，不覆盖尾部操作', () => {
    expect(css).toMatch(/\.row:hover \.main[\s\S]*?padding-right:\s*var\(--actions-w\)/s)
    expect(css).toMatch(/\.row:hover \.titleWrap[\s\S]*?mask-image:/s)
    expect(css).toMatch(/\.actions\s*\{[\s\S]*?z-index:\s*1/s)
    expect(css).toMatch(/\.actionsFade\s*\{[\s\S]*?linear-gradient/s)
    expect(source).toContain('styles.actionsFade')
  })
})
