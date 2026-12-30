/**
 * @name directory-picker.test.ts
 * @description 自动化测试：目录选择器支持新建目录，并自动回退无效初始路径。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { isManagedWorkspace } from '@pages/sessions/lib/workspace'

const HERE = dirname(fileURLToPath(import.meta.url))
const PICKER = join(HERE, '../../src/pages/sessions/components/dialogs/DirectoryPickerDialog.tsx')
const FS_ENDPOINT = join(HERE, '../../src/widgets/api/endpoints/fs.ts')
const pickerSource = readFileSync(PICKER, 'utf8')
const fsSource = readFileSync(FS_ENDPOINT, 'utf8')

describe('目录选择器新建目录与云端托管目录', () => {
  it('目录选择器提供新建目录入口并调用新建接口', () => {
    expect(pickerSource).toContain('新建目录')
    expect(pickerSource).toContain('api.createDirectory')
    expect(pickerSource).toContain('directory-picker-new')
    expect(fsSource).toContain('createDirectory')
    expect(fsSource).toContain("method: 'POST'")
  })

  it('初始路径失效时自动回退到个人目录/主目录', () => {
    expect(pickerSource).toContain('fallbackToHome')
    expect(pickerSource).toContain('load(initialPath, initialPath !== undefined)')
  })

  it('识别本地与云端服务端托管会话目录', () => {
    expect(isManagedWorkspace('/repo/.dsh/workspaces/owner/session')).toBe(true)
    expect(
      isManagedWorkspace(
        '/workspaces/ee59a190-a623-4738-8039-3a5d617bf887/6cabd740-fd1a-425f-a8a1-9a1593c19c9e',
      ),
    ).toBe(true)
    expect(isManagedWorkspace('/workspaces/ee59a190-a623-4738-8039-3a5d617bf887/docs')).toBe(false)
    expect(isManagedWorkspace(null)).toBe(false)
  })
})
