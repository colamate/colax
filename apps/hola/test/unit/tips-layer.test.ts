/**
 * @name tips-layer.test.ts
 * @description 自动化测试：提示层高于弹窗遮罩
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOLA = join(HERE, '../../src')
const MANAGER = join(HERE, '../../../manager/src')

function css(path: string): string {
  return readFileSync(path, 'utf8')
}

describe('提示层优先级', () => {
  it('Hola 的提示层级高于遮罩层', () => {
    const tokens = css(join(HOLA, 'common/styles/tokens.css'))
    expect(tokens).toMatch(/--z-tip:\s*100;/)
    expect(tokens).toMatch(/--z-overlay:\s*50;/)
    expect(css(join(HOLA, 'widgets/ui/alert.module.css'))).toMatch(
      /\.alert\s*\{[^}]*z-index:\s*var\(--z-tip\)/s,
    )
    expect(css(join(HOLA, 'widgets/ui/overlay.module.css'))).toMatch(
      /\.positioner\s*\{[^}]*z-index:\s*var\(--z-tip\)/s,
    )
    // #root 不能创建独立层叠上下文，否则页面内提示无法越过挂在 body 上的弹窗遮罩。
    expect(css(join(HOLA, 'common/styles/base.css'))).not.toMatch(
      /#root\s*\{[^}]*isolation:\s*isolate/s,
    )
  })

  it('Manager 迁移 Ant Design 后仍保留提示层令牌（message/Tooltip 由 antd 管理）', () => {
    const tokens = css(join(MANAGER, 'common/styles/tokens.css'))
    expect(tokens).toMatch(/--z-tip:\s*100;/)
    expect(tokens).toMatch(/--z-overlay:\s*50;/)
  })
})
