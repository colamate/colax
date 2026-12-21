/**
 * @name session-row-layout.test.ts
 * @description 自动化测试：会话行归档状态
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * 会话行归档状态回归（v0.20.9）：悬停出现「取消归档」操作时，
 * 「已归档」徽标必须让位，二者不能同时显示或相互重叠。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const COMPONENTS = join(HERE, '../../src/pages/sessions/components')

const source = readFileSync(join(COMPONENTS, 'SessionRow.tsx'), 'utf8')
const css = readFileSync(join(COMPONENTS, 'SessionRow.module.css'), 'utf8')

describe('会话行归档状态', () => {
  it('悬停或键盘聚焦时隐藏已归档徽标', () => {
    expect(css).toMatch(/\.row:hover \.archivedBadge[\s\S]*?display:\s*none/s)
    expect(css).toMatch(/\.row:has\(button:focus-visible\) \.archivedBadge[\s\S]*?display:\s*none/s)
  })

  it('触屏设备操作区常显时同样隐藏徽标', () => {
    expect(css).toMatch(/@media \(hover: none\)[\s\S]*?\.archivedBadge[\s\S]*?display:\s*none/s)
  })

  it('归档行动作仍是取消归档', () => {
    expect(source).toContain("archived ? '取消归档' : '归档会话'")
    expect(source).toContain('<RotateCcw />')
  })
})
