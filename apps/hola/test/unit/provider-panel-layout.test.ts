/**
 * @name provider-panel-layout.test.ts
 * @description 自动化测试：供应商卡片布局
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
 * 供应商卡片布局回归（v0.20.8）：卡片固定两行。
 * 首行：名称 + 类型 + 右侧检测/编辑/删除；次行：baseURL + 右侧启用状态。
 * 供应商级默认与模型/密钥标识不再出现，默认只属于模型。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const SETTINGS = join(HERE, '../../src/pages/sessions/components/settings')

const panel = readFileSync(join(SETTINGS, 'ProviderPanel.tsx'), 'utf8')
const editor = readFileSync(join(SETTINGS, 'ProviderEditor.tsx'), 'utf8')
const css = readFileSync(join(SETTINGS, 'ProviderPanel.module.css'), 'utf8')

describe('供应商卡片布局', () => {
  it('移除供应商级默认与模型/密钥标识', () => {
    expect(panel).not.toContain('设为默认')
    expect(panel).not.toContain('provider.isDefault')
    expect(panel).not.toContain('wireLabel')
    expect(panel).not.toContain('模型：')
    expect(panel).not.toContain('密钥：')
    expect(panel).not.toContain('styles.defaultButton')
    expect(panel).not.toContain('styles.meta')
    expect(editor).not.toContain('设为默认')
    expect(editor).not.toContain('form.isDefault')
  })

  it('卡片保持两行结构', () => {
    expect(css).toMatch(/\.cardBody\s*\{[^}]*flex-direction:\s*column/s)
    expect(panel).toContain('styles.row')
    expect(panel).toContain('styles.secondaryRow')
    expect(css).toMatch(/\.secondaryRow\s*\{[^}]*align-items:\s*center/s)
  })

  it('首行：名称与类型在左，检测/编辑/删除在右', () => {
    const row =
      /<div className=\{styles\.row\}>([\s\S]*?)<\/div>\s*<div className=\{styles\.secondaryRow\}>/.exec(
        panel,
      )
    expect(row).not.toBeNull()
    const [body = ''] = row ?? []
    expect(body.indexOf('styles.providerName')).toBeGreaterThan(-1)
    expect(body.indexOf('styles.kindBadge')).toBeGreaterThan(-1)
    expect(body.indexOf('styles.rowActions')).toBeGreaterThan(-1)
    expect(body.indexOf('检测')).toBeLessThan(body.indexOf('编辑供应商'))
    expect(body.indexOf('编辑供应商')).toBeLessThan(body.indexOf('删除供应商'))
    expect(css).toMatch(/\.rowActions\s*\{[^}]*margin-left:\s*auto/s)
  })

  it('次行：baseURL 在左，启用状态与开关在右', () => {
    const secondary =
      /<div className=\{styles\.secondaryRow\}>([\s\S]*?)<\/div>\s*<\/CardContent>/.exec(panel)
    expect(secondary).not.toBeNull()
    const [body = ''] = secondary ?? []
    expect(body.indexOf('styles.baseUrl')).toBeGreaterThan(-1)
    expect(body.indexOf('styles.enableState')).toBeGreaterThan(body.indexOf('styles.baseUrl'))
    expect(body).toContain('<Switch')
    expect(css).toMatch(/\.enableState\s*\{[^}]*margin-left:\s*auto/s)
  })
})
