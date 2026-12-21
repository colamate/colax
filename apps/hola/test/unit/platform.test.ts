/**
 * @name platform.test.ts
 * @description 自动化测试：isDesktopTarget
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { isDesktopTarget } from '../../src/widgets/platform/index'

describe('isDesktopTarget', () => {
  it('honours the build-time VITE_PLATFORM flag', () => {
    expect(isDesktopTarget('desktop', false)).toBe(true)
    expect(isDesktopTarget('web', false)).toBe(false)
  })

  it('detects the Tauri runtime when the flag is absent', () => {
    expect(isDesktopTarget(undefined, true)).toBe(true)
  })

  it('keeps the web target in a plain browser', () => {
    expect(isDesktopTarget(undefined, false)).toBe(false)
  })
})
