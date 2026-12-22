/**
 * @name session-config-workspace.test.ts
 * @description 自动化测试：会话配置切换工作区时同步工作目录
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import {
  NO_PROJECT_VALUE,
  resolveSessionWorkspaceDir,
  workspaceDirForProject,
} from '@pages/sessions/lib/workspace'

const HERE = dirname(fileURLToPath(import.meta.url))
const DIALOG = join(HERE, '../../src/pages/sessions/components/dialogs/SessionConfigDialog.tsx')
const DIALOG_CSS = join(
  HERE,
  '../../src/pages/sessions/components/dialogs/SessionConfigDialog.module.css',
)
const source = readFileSync(DIALOG, 'utf8')
const css = readFileSync(DIALOG_CSS, 'utf8')

const PROJECTS = [
  { id: 'p1', path: '/repo/colax' },
  { id: 'p2', path: '/repo/demo' },
]

describe('会话配置工作区与工作目录', () => {
  it('切换工作区时目录跟随所选工作区，默认工作区清空目录', () => {
    expect(workspaceDirForProject('p1', PROJECTS)).toBe('/repo/colax')
    expect(workspaceDirForProject('p2', PROJECTS)).toBe('/repo/demo')
    expect(workspaceDirForProject(NO_PROJECT_VALUE, PROJECTS)).toBe('')
  })

  it('保存时手动目录优先；留空跟随工作区；默认工作区交给服务端托管', () => {
    expect(resolveSessionWorkspaceDir('/custom/dir', 'p1', PROJECTS)).toBe('/custom/dir')
    expect(resolveSessionWorkspaceDir('  /custom/dir  ', 'p1', PROJECTS)).toBe('/custom/dir')
    expect(resolveSessionWorkspaceDir('', 'p1', PROJECTS)).toBe('/repo/colax')
    expect(resolveSessionWorkspaceDir('', NO_PROJECT_VALUE, PROJECTS)).toBeNull()
  })

  it('弹窗在工作区变更时同步目录，并提供目录选择器与说明', () => {
    expect(source).toContain('workspaceDirForProject')
    expect(source).toContain('resolveSessionWorkspaceDir')
    expect(source).toContain('const changeProject =')
    expect(source).toContain('onValueChange={(value) => changeProject(String(value))}')
    expect(source).toContain('DirectoryPickerDialog')
    expect(source).toContain('选择目录')
    expect(source).toContain('工作目录是助手执行命令、读写文件与右侧工作台使用的实际目录')
    expect(css).toMatch(/\.pathRow\s*\{[^}]*display:\s*flex/s)
    expect(css).toMatch(/\.hint\s*\{[^}]*font-size:\s*var\(--fs-xs\)/s)
  })
})
