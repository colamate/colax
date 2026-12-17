/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
