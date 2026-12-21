/**
 * @name permissions.test.ts
 * @description 自动化测试：权限预设偏好
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { parsePreferences, DEFAULT_PREFERENCES } from '@/common/config/preferences'
import {
  PERMISSION_PRESETS,
  isPermissionPresetId,
  permissionPresetLabel,
} from '@/common/config/permissions'

describe('权限预设偏好', () => {
  it('默认工作区可写并校验合法值', () => {
    expect(DEFAULT_PREFERENCES.defaultPermission).toBe('workspace-write')
    expect(isPermissionPresetId('full-access')).toBe(true)
    expect(isPermissionPresetId('root')).toBe(false)
    expect(permissionPresetLabel('read-only')).toBe('只读')
    expect(PERMISSION_PRESETS.find((item) => item.id === 'full-access')?.risk).toBe(true)
  })

  it('解析偏好时非法 defaultPermission 回退默认，合法值保留', () => {
    expect(parsePreferences('{"defaultPermission":"root"}').defaultPermission).toBe(
      'workspace-write',
    )
    expect(parsePreferences('{"defaultPermission":"read-only"}').defaultPermission).toBe(
      'read-only',
    )
  })
})
