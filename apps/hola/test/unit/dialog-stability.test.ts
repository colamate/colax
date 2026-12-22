/**
 * @name dialog-stability.test.ts
 * @description 自动化测试：弹窗高度不随内容多少跳动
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

describe('弹窗高度稳定性', () => {
  it('目录选择弹窗固定高度，列表只做内部滚动', () => {
    const picker = css(
      join(HOLA, 'pages/sessions/components/dialogs/DirectoryPickerDialog.module.css'),
    )
    expect(picker).toMatch(/\.content\s*\{[^}]*height:\s*min\(560px, 85vh\)/s)
    expect(picker).toMatch(/\.content\s*\{[^}]*display:\s*flex/s)
    expect(picker).toMatch(/\.list\s*\{[^}]*min-height:\s*0/s)
    expect(picker).toMatch(/\.list\s*\{[^}]*flex:\s*1/s)
    expect(picker).not.toMatch(/\.list\s*\{[^}]*max-height:/s)
  })

  it('反馈弹窗底部按钮贴住弹窗下沿', () => {
    const feedbackCss = css(join(HOLA, 'pages/sessions/components/FeedbackDialog.module.css'))
    expect(feedbackCss).toMatch(/\.footer\s*\{[^}]*margin-top:\s*auto/s)
    expect(
      readFileSync(join(HOLA, 'pages/sessions/components/FeedbackDialog.tsx'), 'utf8'),
    ).toContain('className={styles.footer}')
  })

  it('固定高度弹窗内容从上向下排列，不被网格拉伸造成大空隙', () => {
    const holaOverlay = css(join(HOLA, 'widgets/ui/overlay.module.css'))
    const managerOverlay = css(join(MANAGER, 'widgets/ui/overlay.module.css'))
    expect(holaOverlay).toMatch(/\.popup\s*\{[^}]*align-content:\s*start/s)
    expect(managerOverlay).toMatch(/\.popup\s*\{[^}]*align-content:\s*start/s)
  })

  it('内容会变化的弹窗都有固定高度或固定滚动区', () => {
    const checks: Array<[string, RegExp]> = [
      [
        'pages/sessions/components/dialogs/ProjectDialog.module.css',
        /\.content\s*\{[^}]*height:\s*min\(420px, 85vh\)/s,
      ],
      [
        'pages/sessions/components/dialogs/SessionConfigDialog.module.css',
        /\.content\s*\{[^}]*height:/s,
      ],
      ['pages/sessions/components/ExportDialog.module.css', /\.preview\s*\{[^}]*height:/s],
      ['pages/sessions/components/ShortcutsDialog.module.css', /\.list\s*\{[^}]*height:/s],
      [
        'pages/sessions/components/FeedbackDialog.module.css',
        /\.content\s*\{[^}]*height:\s*min\(400px, 85vh\)/s,
      ],
      ['pages/sessions/components/settings/ModelEditDialog.module.css', /height:/],
      [
        'pages/sessions/components/settings/ProviderPanel.module.css',
        /\.formContent\s*\{[^}]*height:/s,
      ],
      ['pages/assets/components/AssetFormDialog.module.css', /\.content\s*\{[^}]*height:/s],
      ['pages/assets/components/PluginConfigDialog.module.css', /\.content\s*\{[^}]*height:/s],
      [
        '../../../manager/src/pages/permissions/components/RoleFormDialog.module.css',
        /\.content\s*\{[^}]*height:/s,
      ],
      [
        '../../../manager/src/pages/permissions/components/ManagerCreateDialog.module.css',
        /\.content\s*\{[^}]*height:/s,
      ],
      [
        '../../../manager/src/pages/permissions/components/ManagerRolesDialog.module.css',
        /\.content\s*\{[^}]*height:/s,
      ],
      ['../../../manager/src/pages/users/users.module.css', /\.dialogContent\s*\{[^}]*height:/s],
    ]
    for (const [path, pattern] of checks) {
      const base = path.startsWith('../') ? join(HERE, path) : join(HOLA, path)
      expect(css(base), path).toMatch(pattern)
    }
  })
})
