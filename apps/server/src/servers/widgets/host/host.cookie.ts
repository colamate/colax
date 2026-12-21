/**
 * @name host.cookie.ts
 * @description Reads the product auth cookie written by the Hola client plugin.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Reads the product auth cookie written by the Hola client plugin.
 *
 * The cookie is the only session store shared by the sign-in gate and every
 * per-user Host, so the reverse proxy uses it to decide which Host a request
 * belongs to. It holds the same short-lived access token the client sends as a
 * bearer header; nothing else here is trusted.
 */

/** Cookie name shared with `hola-account` (`COOKIE_NAME`). */
export const AUTH_COOKIE = 'colax.auth.v1'

export interface CookieSession {
  readonly userId: string
  readonly accessToken: string
}

function cookieValue(header: string, name: string): string | undefined {
  const prefix = `${name}=`
  for (const part of header.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) {
      const value = entry.slice(prefix.length)
      return value === '' ? undefined : value
    }
  }
  return undefined
}

/** Returns the session encoded in the cookie, or `undefined` when absent/invalid. */
export function readAuthCookie(header: string | undefined): CookieSession | undefined {
  if (header === undefined || header === '') {
    return undefined
  }

  const value = cookieValue(header, AUTH_COOKIE)
  if (value === undefined) {
    return undefined
  }

  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Partial<CookieSession>
    if (typeof parsed.userId === 'string' && typeof parsed.accessToken === 'string') {
      return { userId: parsed.userId, accessToken: parsed.accessToken }
    }
  } catch {
    // Malformed cookies are treated as signed out, never as an error.
  }

  return undefined
}
