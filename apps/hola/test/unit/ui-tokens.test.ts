/**
 * @name ui-tokens.test.ts
 * @description 自动化测试：UI 令牌守卫
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * UI 令牌守卫：扫描 Hola 与 Manager 的 CSS Modules，确保视觉规范不被回退。
 *
 * 本用例对应 v0.19.1 缺陷（输入框常驻灰影、字号/圆角游离值、开关开态反转），
 * 修复前必然失败，修复后通过；新增组件必须继续满足这些规则。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const APPS_ROOT = join(HERE, '../../..')

/** 递归收集指定目录下所有 CSS Modules。 */
function collectModuleCss(root: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const full = join(root, entry.name)
    if (entry.isDirectory()) found.push(...collectModuleCss(full))
    else if (entry.name.endsWith('.module.css')) found.push(full)
  }
  return found
}

const targets = [
  { app: 'hola', root: join(APPS_ROOT, 'hola/src') },
  { app: 'manager', root: join(APPS_ROOT, 'manager/src') },
]

const files = targets.flatMap((t) => collectModuleCss(t.root).map((path) => ({ app: t.app, path })))

describe('UI 令牌守卫', () => {
  it('组件 CSS 不出现裸 px 字号与圆角', () => {
    const offenders: string[] = []
    for (const { path } of files) {
      const css = readFileSync(path, 'utf8')
      const lines = css.split('\n')
      lines.forEach((line, index) => {
        if (/font-size:\s*\d+px/.test(line) || /border-radius:\s*\d+px/.test(line)) {
          offenders.push(`${path}:${index + 1} ${line.trim()}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })

  it('行高只使用 --lh-* 令牌', () => {
    const offenders: string[] = []
    for (const { path } of files) {
      const css = readFileSync(path, 'utf8')
      const lines = css.split('\n')
      lines.forEach((line, index) => {
        if (/line-height:\s*[0-9]/.test(line)) {
          offenders.push(`${path}:${index + 1} ${line.trim()}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })

  it('间距只用 --sp-* 令牌（图标对齐的 calc 例外）', () => {
    const offenders: string[] = []
    const spacing =
      /^(gap|row-gap|column-gap|padding|padding-top|padding-right|padding-bottom|padding-left|padding-block|padding-inline|margin|margin-top|margin-right|margin-bottom|margin-left|margin-block|margin-inline):\s*([^;]*);/
    for (const { path } of files) {
      const lines = readFileSync(path, 'utf8').split('\n')
      lines.forEach((line, index) => {
        const match = spacing.exec(line.trim())
        if (!match) return
        const value = match[2] ?? ''
        if (value.includes('px') && !value.includes('calc(var(--icon-')) {
          offenders.push(`${path}:${index + 1} ${line.trim()}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })

  it('扁平表面不使用常驻阴影', () => {
    const offenders: string[] = []
    for (const { path } of files) {
      const css = readFileSync(path, 'utf8')
      if (/box-shadow:\s*var\(--shadow-sm\)/.test(css)) offenders.push(path)
    }
    expect(offenders).toEqual([])
  })

  it('开关：关态中性轨道、开态强调色、滑块常白', () => {
    // Manager 已迁移 Ant Design，开关由 antd 提供；这里守卫 Hola 自研组件。
    for (const app of ['hola']) {
      const css = readFileSync(join(APPS_ROOT, `${app}/src/widgets/ui/switch.module.css`), 'utf8')
      expect(css).toContain('background: var(--c-switch-off)')
      expect(css).toContain('.switch[data-checked] {')
      expect(css).toMatch(/\.switch\[data-checked\]\s*\{\s*background:\s*var\(--c-accent\)/s)
      expect(css).toContain('background: var(--c-invert-fg)')
      expect(css).not.toContain('data-hola-theme')
      expect(css).not.toContain('data-manager-theme')
    }
  })

  it('两端主题属性不串用，设计令牌齐全', () => {
    const holaTokens = readFileSync(join(APPS_ROOT, 'hola/src/common/styles/tokens.css'), 'utf8')
    const managerTokens = readFileSync(
      join(APPS_ROOT, 'manager/src/common/styles/tokens.css'),
      'utf8',
    )
    for (const token of ['--fs-title', '--lh-body', '--c-switch-off', '--c-control-selected']) {
      expect(holaTokens).toContain(token)
      expect(managerTokens).toContain(token)
    }
    const managerCss = files
      .filter((f) => f.app === 'manager')
      .map((f) => readFileSync(f.path, 'utf8'))
      .join('\n')
    const holaCss = files
      .filter((f) => f.app === 'hola')
      .map((f) => readFileSync(f.path, 'utf8'))
      .join('\n')
    expect(managerCss).not.toContain('data-hola-theme')
    expect(holaCss).not.toContain('data-manager-theme')
  })

  it('所有禁用的输入控件与按钮统一置灰', () => {
    for (const app of ['hola']) {
      const base = readFileSync(join(APPS_ROOT, `${app}/src/common/styles/base.css`), 'utf8')
      expect(base).toMatch(
        /button:disabled,\s*input:disabled,\s*textarea:disabled,\s*select:disabled\s*\{[^}]*opacity:\s*0\.5/s,
      )
    }
  })

  it('按钮具备统一按下动画', () => {
    for (const app of ['hola']) {
      const base = readFileSync(join(APPS_ROOT, `${app}/src/common/styles/base.css`), 'utf8')
      expect(base).toContain('@keyframes button-tap')
      expect(base).toMatch(/button:active:not\(:disabled\)\s*\{[^}]*animation:\s*button-tap/s)
    }
  })

  it('外观档位与设置画布不退化为纯白同色', () => {
    const holaTokens = readFileSync(join(APPS_ROOT, 'hola/src/common/styles/tokens.css'), 'utf8')
    // 字号与圆角档位只覆盖令牌值，组件仍只引用变量。
    expect(holaTokens).toContain("html[data-hola-font='small']")
    expect(holaTokens).toContain("html[data-hola-font='large']")
    expect(holaTokens).toContain("html[data-hola-radius='small']")
    expect(holaTokens).toContain("html[data-hola-radius='large']")

    // 设置内容区用浅灰画布，白色卡片才能与底色区分。
    const settingsBody = readFileSync(
      join(APPS_ROOT, 'hola/src/pages/sessions/components/SettingsDrawer.module.css'),
      'utf8',
    )
    expect(settingsBody).toMatch(/\.body\s*\{[^}]*background:\s*var\(--c-sunken\)/s)

    // 选择器弹层要能滚动：高度受可用空间约束，列表自身滚动（Manager 使用 antd Select）。
    for (const app of ['hola']) {
      const select = readFileSync(
        join(APPS_ROOT, `${app}/src/widgets/ui/select.module.css`),
        'utf8',
      )
      expect(select).toContain('var(--available-height, 288px)')
      expect(select).toMatch(/\.list\s*\{[^}]*overflow-y:\s*auto/s)
    }
  })

  it('加载指示器在减少动态效果下仍保持动画', () => {
    for (const app of ['hola']) {
      const spinner = readFileSync(join(APPS_ROOT, `${app}/src/widgets/ui/spinner.tsx`), 'utf8')
      const skeleton = readFileSync(join(APPS_ROOT, `${app}/src/widgets/ui/skeleton.tsx`), 'utf8')
      const base = readFileSync(join(APPS_ROOT, `${app}/src/common/styles/base.css`), 'utf8')
      // 旋转/脉冲属于必要反馈，不能因为系统减少动态效果变成静态图。
      expect(spinner).toContain('data-motion-essential')
      expect(skeleton).toContain('data-motion-essential')
      expect(base).toMatch(
        /@media \(prefers-reduced-motion: reduce\)[\s\S]*?:not\(\[data-motion-essential\]\)/s,
      )
    }
  })
})
