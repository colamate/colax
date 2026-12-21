/**
 * @name app-version.test.ts
 * @description 自动化测试：应用版本
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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
