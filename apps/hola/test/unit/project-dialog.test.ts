/**
 * @name project-dialog.test.ts
 * @description 自动化测试：添加工作区使用目录选择器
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
const DIALOG = join(HERE, '../../src/pages/sessions/components/dialogs/ProjectDialog.tsx')

const source = readFileSync(DIALOG, 'utf8')
const dialogCss = readFileSync(
  join(HERE, '../../src/pages/sessions/components/dialogs/ProjectDialog.module.css'),
  'utf8',
)

describe('添加工作区弹窗', () => {
  it('文件目录改为目录选择器，不再手动输入路径', () => {
    expect(source).toContain('DirectoryPickerDialog')
    expect(source).toContain('选择目录')
    expect(source).toContain('pickPath')
    expect(source).toMatch(/id="project-path"[\s\S]*?readOnly/s)
  })

  it('弹窗高度紧凑且底部操作区贴住下沿', () => {
    expect(dialogCss).toMatch(/\.content\s*\{[^}]*height:\s*min\(420px, 85vh\)/s)
    expect(dialogCss).toMatch(/\.form\s*\{[^}]*flex:\s*1/s)
    expect(dialogCss).toMatch(/\.footer\s*\{[^}]*margin-top:\s*auto/s)
    expect(source).toContain('className={styles.footer}')
  })
})
