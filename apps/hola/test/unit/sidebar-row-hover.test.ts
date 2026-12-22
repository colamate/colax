/**
 * @name sidebar-row-hover.test.ts
 * @description 自动化测试：侧栏复合行悬停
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
const sessionTsx = readFileSync(join(COMPONENTS, 'SessionRow.tsx'), 'utf8')
const accountCss = readFileSync(join(COMPONENTS, 'SidebarAccountMenu.module.css'), 'utf8')
const projectGroupTsx = readFileSync(join(COMPONENTS, 'ProjectGroup.tsx'), 'utf8')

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

  it('搜索输入框聚焦不出现强调色描边', () => {
    expect(siderCss).toMatch(
      /\.searchInput:focus,\s*\.searchInput:focus-visible\s*\{[^}]*outline:\s*none/s,
    )
    expect(siderCss).toMatch(/\.search:focus-within\s*\{[^}]*border-color:\s*var\(--c-border\)/s)
    expect(siderCss).not.toMatch(/\.search:focus-within\s*\{[^}]*--c-border-strong/s)
  })

  it('工作区悬停展开图标使用 ChevronRight 而不是空心三角', () => {
    expect(projectGroupTsx).toContain('import {')
    expect(projectGroupTsx).toContain('ChevronRight')
    expect(projectGroupTsx).not.toContain('TriangleRight')
  })

  it('侧栏新会话按钮与搜索区使用对齐后的几何令牌', () => {
    expect(siderCss).toMatch(/\.newChat\s*\{[^}]*height:\s*calc\(var\(--ctrl-h\)/)
    expect(siderCss).toMatch(/\.search\s*\{[^}]*height:\s*var\(--ctrl-h-sm\)/s)
    expect(siderCss).toMatch(/\.newChat:hover \.newChatShortcut/s)
  })

  it('会话行铺满目录宽度，标题通过行内缩进保持原位', () => {
    expect(projectCss).not.toMatch(/\.list\s*\{[^}]*padding-left/s)
    expect(sessionCss).toMatch(
      /\.main\s*\{[^}]*padding:\s*0 var\(--sp-2-5\) 0 calc\(var\(--sp-5\) \+ var\(--sp-2-5\)\)/s,
    )
    expect(sessionCss).toMatch(/\.mainSelecting\s*\{[^}]*padding-left:\s*var\(--sp-2-5\)/s)
  })

  it('运行中 loading 与异常标识绝对定位，不推动标题文字', () => {
    expect(sessionCss).toMatch(/\.runtime\s*\{[^}]*position:\s*absolute/s)
    expect(sessionCss).toMatch(/\.runtimeSpinner\s*\{[^}]*animation:\s*spin/s)
    expect(sessionCss).toContain('@keyframes spin')
    expect(sessionCss).not.toContain('runtimeDot')
    expect(sessionTsx).toContain('data-testid="session-running-indicator"')
    expect(sessionTsx).toContain('<CircleAlert />')
    // 状态标识与标题容器分离，状态切换不会改变标题 flex 布局。
    expect(sessionTsx).not.toMatch(/styles\.titleWrap[\s\S]{0,200}runtime/)
  })
})
