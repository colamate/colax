/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * 侧栏交互回归：对齐上游 ui-workspace 后，工作区行、会话行与账户行都必须
 * 满足「整行底色 + 行尾操作悬停出现 + 快捷键提示」三项约定。
 *
 * 用例读取组件 CSS，与 `ui-tokens.test.ts` 的约定一致。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const COMPONENTS = join(HERE, '../../src/pages/sessions/components')

const projectCss = readFileSync(join(COMPONENTS, 'ProjectGroup.module.css'), 'utf8')
const siderCss = readFileSync(join(COMPONENTS, 'LeftSider.module.css'), 'utf8')
const sessionCss = readFileSync(join(COMPONENTS, 'SessionRow.module.css'), 'utf8')
const accountCss = readFileSync(join(COMPONENTS, 'SidebarAccountMenu.module.css'), 'utf8')

describe('侧栏复合行悬停', () => {
  it('工作区行由行容器提供整块底色，悬停才显示更多与新会话', () => {
    expect(projectCss).toMatch(
      /\.head:hover,\s*\.head:focus-within\s*\{[^}]*background:\s*var\(--c-hover\)/s,
    )
    // 主体按钮自己不再绘制底色，避免与行底色错位成两段。
    expect(projectCss).not.toMatch(/\.main:hover[^{]*\{[^}]*background:/s)
    expect(projectCss).toMatch(/\.head:hover \.actions,\s*\.head:focus-within \.actions\s*\{/s)
    expect(projectCss).toMatch(/\.head:hover \.folder\s*\{[^}]*display:\s*none/s)
  })

  it('工作区行尾图标按钮只改颜色，不再叠加第二块底色', () => {
    expect(projectCss).toMatch(/\.head \.actionButton:hover[^{]*\{[^}]*background:\s*transparent/s)
  })

  it('会话行打开菜单时保持悬停底色并隐藏时间', () => {
    expect(sessionCss).toMatch(/\.menuOpen\s*\{[^}]*background:\s*var\(--c-hover\)/s)
    expect(sessionCss).toMatch(/\.menuOpen \.time\s*\{[^}]*display:\s*none/s)
    expect(sessionCss).toMatch(/\.menuOpen \.actions\s*\{[^}]*opacity:\s*1/s)
  })

  it('账户入口由单一触发器提供整块底色', () => {
    expect(accountCss).toMatch(
      /\.trigger:hover,\s*\.trigger:focus-visible\s*\{[^}]*background:\s*var\(--c-hover\)/s,
    )
    expect(siderCss).not.toMatch(/\.settingsButton/)
  })

  it('侧栏新会话按钮与搜索区使用对齐后的几何令牌', () => {
    expect(siderCss).toMatch(/\.newChat\s*\{[^}]*height:\s*calc\(var\(--ctrl-h\)/)
    expect(siderCss).toMatch(/\.search\s*\{[^}]*height:\s*var\(--ctrl-h-sm\)/s)
    expect(siderCss).toMatch(/\.newChat:hover \.newChatShortcut/s)
  })
})
