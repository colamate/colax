/**
 * @name chat.permissions.test.ts
 * @description 自动化测试：权限预设校验
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { isPermissionPresetId } from '../../../../../src/servers/widgets/chat/chat.permissions.js'

describe('权限预设校验', () => {
  it('只接受三个已知预设', () => {
    expect(isPermissionPresetId('read-only')).toBe(true)
    expect(isPermissionPresetId('workspace-write')).toBe(true)
    expect(isPermissionPresetId('full-access')).toBe(true)
    expect(isPermissionPresetId('')).toBe(false)
    expect(isPermissionPresetId('auto')).toBe(false)
  })
})
