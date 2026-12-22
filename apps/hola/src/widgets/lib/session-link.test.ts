/**
 * @name session-link.test.ts
 * @description 自动化测试：session link
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { readSessionIdFromSearch, sessionUrl } from '@widget/lib/session-link'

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
