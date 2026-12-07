/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import {
  AUTH_COOKIE,
  readAuthCookie,
} from '../../../../../../../src/servers/api/widget/module/host/host.cookie.js'

function cookieHeader(value: string): string {
  return `other=1; ${AUTH_COOKIE}=${encodeURIComponent(value)}; tail=2`
}

describe('readAuthCookie', () => {
  it('reads the user id and access token from the shared cookie', () => {
    const session = readAuthCookie(
      cookieHeader(
        JSON.stringify({
          email: 'hola@colajs.com',
          userId: 'user-1',
          accessToken: 'token-1',
          refreshToken: 'refresh-1',
        }),
      ),
    )

    expect(session).toEqual({ userId: 'user-1', accessToken: 'token-1' })
  })

  it('ignores requests without the cookie or without a header', () => {
    expect(readAuthCookie(undefined)).toBeUndefined()
    expect(readAuthCookie('')).toBeUndefined()
    expect(readAuthCookie('other=1')).toBeUndefined()
    expect(readAuthCookie(`${AUTH_COOKIE}=`)).toBeUndefined()
  })

  it('rejects malformed and incomplete payloads', () => {
    expect(readAuthCookie(cookieHeader('not-json'))).toBeUndefined()
    expect(readAuthCookie(cookieHeader(JSON.stringify({ userId: 'user-1' })))).toBeUndefined()
    expect(readAuthCookie(cookieHeader(JSON.stringify({ accessToken: 'token-1' })))).toBeUndefined()
    expect(readAuthCookie(`${AUTH_COOKIE}=%E0%A4%A`)).toBeUndefined()
  })
})
