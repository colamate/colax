/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
