/**
 * @name motion-design.test.ts
 * @description 自动化测试：Alpha Admin 设计工程令牌、动效原语与无障碍降级
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildAntdTheme } from '@common/config/antd-theme'
import { DEFAULT_THEME } from '@common/config/themes'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

function collectCss(root: string): Array<{ file: string; source: string }> {
  const files: Array<{ file: string; source: string }> = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const full = join(root, entry.name)
    if (entry.isDirectory()) files.push(...collectCss(full))
    else if (entry.name.endsWith('.css')) {
      files.push({ file: full.slice(SRC.length + 1), source: readFileSync(full, 'utf8') })
    }
  }
  return files
}

describe('Alpha Admin 设计工程与动效规范', () => {
  it('动效令牌统一提供强 ease-out / ease-in-out 曲线与时长阶梯', () => {
    const tokens = read('common/styles/tokens.css')
    expect(tokens).toContain('--dur-fast: 120ms')
    expect(tokens).toContain('--dur: 180ms')
    expect(tokens).toContain('--dur-slow: 240ms')
    expect(tokens).toContain('--ease-out: cubic-bezier(0.23, 1, 0.32, 1)')
    expect(tokens).toContain('--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)')
    expect(tokens).toContain('--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)')
  })

  it('Ant Design 主题同步动效令牌并支持 reduced-motion 关闭', () => {
    const normal = buildAntdTheme(DEFAULT_THEME)
    expect(normal.token?.motion).toBe(true)
    expect(normal.token?.motionDurationFast).toBe('120ms')
    expect(normal.token?.motionEaseOut).toBe('cubic-bezier(0.23, 1, 0.32, 1)')

    const reduced = buildAntdTheme(DEFAULT_THEME, { reducedMotion: true })
    expect(reduced.token?.motion).toBe(false)
    expect(reduced.token?.motionEaseOut).toBe('cubic-bezier(0.23, 1, 0.32, 1)')
  })

  it('按钮按压反馈使用 0.97 缩放且仅在允许动效时启用', () => {
    const motion = read('common/styles/motion.css')
    expect(motion).toContain('@media (prefers-reduced-motion: no-preference)')
    expect(motion).toContain('transform: scale(0.97)')
    expect(motion).toContain(
      'transition-property: color, background-color, border-color, box-shadow, transform',
    )
    expect(motion).toContain('@media (prefers-reduced-motion: reduce)')
    expect(motion).not.toContain('transition: all')
    expect(motion).not.toContain('scale(0)')

    const base = read('common/styles/base.css')
    expect(base).toContain('-webkit-tap-highlight-color: transparent')
    expect(base).toContain('touch-action: manipulation')
    expect(read('common/styles/index.css')).toContain("@import '@common/styles/motion.css'")
  })

  it('顶栏材质、登录卡片与设置面板具备降级路径', () => {
    const appCss = read('App.module.css')
    expect(appCss).toContain('backdrop-filter: blur(20px) saturate(180%)')
    expect(appCss).toContain('prefers-reduced-transparency: reduce')
    expect(appCss).toContain('prefers-contrast: more')
    expect(appCss).toContain('safe-area-inset-top')
    expect(appCss).toContain('animation: page-enter var(--dur-fast) var(--ease-out)')

    const loginCss = read('pages/login/login.module.css')
    expect(loginCss).toContain('animation: login-card-enter var(--dur-slow) var(--ease-out)')
    expect(loginCss).toContain('prefers-reduced-motion: reduce')
    expect(loginCss).toContain('scale(0.985)')
    expect(loginCss).not.toContain('scale(0)')

    const settingsCss = read('widgets/module/settingsPanel/settingsPanel.module.css')
    expect(settingsCss).toContain('settings-enter-forward')
    expect(settingsCss).toContain('settings-enter-back')
    expect(settingsCss).toContain('prefers-reduced-motion: reduce')
  })

  it('全量样式禁止 transition: all、scale(0) 与未命名的 transition 简写', () => {
    for (const { file, source } of collectCss(SRC)) {
      expect(source, file).not.toMatch(/transition\s*:\s*all\b/)
      expect(source, file).not.toMatch(/scale\(\s*0\s*\)/)
      expect(source, file).not.toMatch(/transition\s*:\s*\d+m?s\s/)
      expect(source, file).not.toMatch(/\bease-in\b(?!-out)/)
    }
  })
})
