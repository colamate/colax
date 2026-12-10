/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import packageJson from '../../package.json'
import { APP_VERSION } from '@/common/config/app-meta'

describe('应用版本', () => {
  it('版本号与 package.json 一致', () => {
    expect(APP_VERSION).toBe(packageJson.version)
  })

  it('版本号符合 semver 三段格式', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
