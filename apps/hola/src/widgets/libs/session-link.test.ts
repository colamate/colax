/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { readSessionIdFromSearch, sessionUrl } from './session-link'

describe('session link', () => {
  it('reads and trims the session_id parameter', () => {
    expect(readSessionIdFromSearch('?session_id=abc')).toBe('abc')
    expect(readSessionIdFromSearch('?session_id=%20abc%20')).toBe('abc')
    expect(readSessionIdFromSearch('?session_id=')).toBeNull()
    expect(readSessionIdFromSearch('?foo=1')).toBeNull()
  })

  it('adds and removes session_id without dropping other parameters', () => {
    expect(sessionUrl('http://hola.local/?foo=1#top', 'abc')).toBe(
      'http://hola.local/?foo=1&session_id=abc#top',
    )
    expect(sessionUrl('http://hola.local/?foo=1&session_id=abc', null)).toBe(
      'http://hola.local/?foo=1',
    )
  })
})
