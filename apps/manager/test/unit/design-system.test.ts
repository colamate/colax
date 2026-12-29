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

describe('Manager 首页布局规范', () => {
  it('分区内容区恢复内边距，分区标题覆盖 Antd 大标题样式，个人中心收敛为 960px 并居中', () => {
    const frameCss = read('widgets/module/page-frame/pageFrame.module.css')
    expect(frameCss).toContain('.panelBodyPadded')
    expect(frameCss).toMatch(/\.panelBodyPadded\s*\{[^}]*padding:\s*var\(--sp-5\)/s)
    expect(frameCss).toMatch(/\.sectionTitle\s*\{[^}]*font-size:\s*var\(--fs-title\)\s*!important/s)
    const profileCss = read('pages/profile/profile.module.css')
    expect(profileCss).toMatch(/\.page\s*\{[^}]*max-width:\s*960px/s)
    expect(profileCss).toContain('margin: 0 auto')
    const appCss = read('App.module.css')
    expect(appCss).toContain('.pageView:has([data-profile-page]) .pageHead')
    const profile = read('pages/profile/profile.tsx')
    expect(profile).toContain('data-profile-page')
    expect(profile).toContain('styles.identity')
    expect(profile).toContain("useMediaQuery('(min-width: 1024px)')")
    expect(profile).toContain('column={wide ? 2 : 1}')
  })

  it('页面头收紧为单行标题 + 副标题，图标不再使用彩色底块', () => {
    const appCss = read('App.module.css')
    const headRule = /(?:^|\n)\.pageHead\s*\{([^}]*)\}/s.exec(appCss)?.[1] ?? ''
    expect(headRule).toContain('align-items: center')
    expect(headRule).not.toContain('border-bottom')
    expect(headRule).not.toContain('flex-direction: column')
    const iconRule = /(?:^|\n)\.pageTitleIcon\s*\{([^}]*)\}/s.exec(appCss)?.[1] ?? ''
    expect(iconRule).not.toContain('background')
    expect(iconRule).not.toContain('width')
    const subtitleRule = /(?:^|\n)\.pageSubtitle\s*\{([^}]*)\}/s.exec(appCss)?.[1] ?? ''
    expect(subtitleRule).toContain('border-left')
  })

  it('会话详情、主题设置与新建角色弹窗排版对齐', () => {
    const detail = read('pages/hola/sessions/SessionDetailDialog.tsx')
    expect(detail).toContain('styles.stats')
    expect(detail).toContain('消息数')
    expect(detail).toContain('事件总数')
    expect(detail).toContain('lastMessage')
    const detailCss = read('pages/hola/sessions/SessionDetailDialog.module.css')
    expect(detailCss).toMatch(/\.time\s*\{[^}]*white-space:\s*nowrap/s)
    expect(detailCss).toMatch(/\.stats\s*\{[^}]*grid-template-columns:\s*repeat\(4/s)
    expect(detailCss).toContain('@media (max-width: 767px)')

    const previewCss = read('pages/hola/hola.module.css')
    expect(previewCss).toMatch(/\.previewMeta\s*\{[^}]*flex-wrap:\s*wrap/s)
    expect(previewCss).toMatch(/\.previewMeta\s*>\s*\*\s*\{[^}]*white-space:\s*nowrap/s)

    const settings = read('widgets/module/settingsPanel/settingsPanel.tsx')
    expect(settings).toContain('styles.fieldRow')
    expect(settings).toContain('颜色')
    expect(settings).not.toContain('styles.group')
    const settingsCss = read('widgets/module/settingsPanel/settingsPanel.module.css')
    expect(settingsCss).toMatch(/\.fieldRow\s*\{[^}]*justify-content:\s*space-between/s)
    expect(settingsCss).toMatch(/\.json\s*\{[^}]*max-height:/s)

    for (const file of [
      'pages/permissions/components/RolePermissionPicker.module.css',
      'pages/permissions/components/RoleChecklist.module.css',
    ]) {
      const css = read(file)
      expect(css, file).toMatch(/\.row\s*\{[^}]*align-items:\s*flex-start/s)
      expect(css, file).toContain('margin-top: var(--sp-0)')
    }
  })
})

describe('Manager 多屏适配与视觉一致性', () => {
  it('表格关闭表头竖线，看板与列表在平板宽度切换紧凑模式，移动端使用底部设置抽屉', () => {
    const baseCss = read('common/styles/base.css')
    expect(baseCss).toMatch(/\.ant-table-thead\s*>\s*tr\s*>\s*th::before[^}]*display:\s*none/s)
    const metric = read('pages/hola/components/MetricDashboard.tsx')
    expect(metric).toContain("useMediaQuery('(max-width: 1023px)')")
    expect(metric).toContain('COMPACT_CARD_BODY_STYLE')
    expect(metric).not.toContain('useIsMobile')
    const operator = read('pages/hola/operators/OperatorDashboard.tsx')
    expect(operator).toContain("useMediaQuery('(max-width: 1023px)')")
    expect(operator).toContain('filterSelectWrap')
    const holaCss = read('pages/hola/hola.module.css')
    expect(holaCss).toMatch(
      /@media \(max-width: 767px\)[\s\S]*?\.metricHint\s*\{[^}]*display:\s*none/s,
    )
    expect(holaCss).toMatch(/\.filterSelectWrap\s*\{[^}]*width:\s*100%/s)
    const app = read('App.tsx')
    expect(app).toMatch(/<SettingsPanel[\s\S]*?mobile=\{isMobile\}/s)
    const settings = read('widgets/module/settingsPanel/settingsPanel.tsx')
    expect(settings).toContain("placement={props.mobile === true ? 'bottom' : 'right'}")
    expect(settings).toContain("view === 'theme' ? '85dvh' : 'auto'")
  })
})
