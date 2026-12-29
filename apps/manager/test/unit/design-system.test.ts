/**
 * @name design-system.test.ts
 * @description 自动化测试：阶段 2 设计令牌、对比度校验、弹层 footer 与主题编辑器一致性
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { accentTokens } from '@common/config/accent'
import { contrastRatio, passesTextContrast } from '@common/config/color-contrast'
import { fontScaleTokens } from '@common/config/themes'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

describe('Alpha Admin 设计系统与弹层一致性（阶段 2）', () => {
  it('间距令牌恢复 4px 网格，字号令牌去重且默认强调色与主题默认一致', () => {
    const tokens = read('common/styles/tokens.css')
    expect(tokens).toContain('--sp-4: 16px')
    expect(tokens).toContain('--sp-5: 20px')
    expect(tokens).toContain('--sp-6: 24px')
    expect(tokens).toContain('--sp-8: 32px')
    expect(tokens).not.toContain('--sp-4: 13px')
    expect(tokens).not.toContain('--fs-md')
    expect(tokens).toContain('--c-accent: #0c45ff')
    expect(accentTokens('#0071e3', false).accent).toBe('#0071e3')
    expect(accentTokens('invalid', false).accent).toBe('#0c45ff')
  })

  it('对比度校验与主题字号派生正确', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5)
    expect(passesTextContrast('#0c45ff')).toBe(true)
    expect(passesTextContrast('#ffff00')).toBe(false)
    expect(fontScaleTokens(13)).toEqual({
      '--fs-xs': '11px',
      '--fs-sm': '12px',
      '--fs-base': '13px',
      '--fs-title': '16px',
      '--fs-lg': '16px',
      '--fs-xl': '20px',
      '--fs-2xl': '24px',
    })
    expect(fontScaleTokens(15)).toMatchObject({
      '--fs-xs': '13px',
      '--fs-sm': '14px',
      '--fs-base': '15px',
      '--fs-title': '18px',
      '--fs-xl': '22px',
    })
  })

  it('表单弹窗统一使用 Modal footer，预览弹窗只保留一层滚动', () => {
    for (const file of [
      'pages/hola/operators/OperatorsPanel.tsx',
      'pages/permissions/components/RoleFormDialog.tsx',
      'pages/permissions/components/ManagerCreateDialog.tsx',
    ]) {
      const source = read(file)
      expect(source, file).not.toContain('footer={null}')
      expect(source, file).toContain('footer={')
      expect(source, file).toContain('form={formInstance}')
    }
    const holaCss = read('pages/hola/hola.module.css')
    expect(holaCss).not.toMatch(/\.previewList\s*\{[^}]*max-height/s)
    expect(holaCss).not.toMatch(/\.previewList\s*\{[^}]*overflow-y/s)
  })

  it('主题编辑器提供实时预览、对比度提示、重置确认与中文说明', () => {
    const panel = read('widgets/module/settingsPanel/settingsPanel.tsx')
    expect(panel).toContain('theme-preview')
    expect(panel).toContain('theme-contrast-warning')
    expect(panel).toContain('Popconfirm')
    expect(panel).toContain('恢复默认主题配置？')
    expect(panel).toContain('同步缩放 Ant Design 组件与自定义界面字号')
    expect(panel).toContain('仅作用于 Ant Design 组件')
    const themes = read('common/config/themes.ts')
    expect(themes).toContain('fontScaleTokens')
    expect(themes).toContain('root.style.setProperty(name, value)')
  })
})
