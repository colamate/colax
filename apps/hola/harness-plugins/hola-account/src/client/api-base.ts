/**
 * @name api-base.ts
 * @description Product auth cookie lifetime: one day from sign-in.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Product auth cookie lifetime: one day from sign-in. */
export const AUTH_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60

/**
 * Loopback development keeps the direct Server address; every deployed domain
 * uses the same-origin `/colax-api/` proxy defined in `infra/nginx`.
 */
export function apiBaseFor(hostname: string): string {
  return isLoopback(hostname) ? 'http://127.0.0.1:3000' : '/colax-api'
}

/**
 * Whether the browser must stay on one origin instead of jumping to a per-user
 * loopback port. On a deployed domain nginx routes the same URL to the signed-in
 * user's Host, and the auth cookie only travels within that origin.
 */
export function usesSharedOrigin(hostname: string): boolean {
  return !isLoopback(hostname)
}

/** Prefix of the dedicated sign-in authority (`login.<product domain>`). */
const LOGIN_PREFIX = 'login.'

/**
 * Whether this page is served by the dedicated sign-in origin. The gate and
 * every per-user Host mint a `dsh-auth-*` cookie with the same name, so they
 * must not share an origin: the Host's cookie would overwrite the gate's.
 */
export function isLoginOrigin(hostname: string): boolean {
  return !isLoopback(hostname) && hostname.startsWith(LOGIN_PREFIX)
}

/** `hola.colajs.com` for `login.hola.colajs.com`; `undefined` everywhere else. */
export function productHostnameFor(hostname: string): string | undefined {
  return isLoginOrigin(hostname) ? hostname.slice(LOGIN_PREFIX.length) : undefined
}

/** `login.hola.colajs.com` for `hola.colajs.com`; `undefined` on loopback. */
export function loginHostnameFor(hostname: string): string | undefined {
  if (isLoopback(hostname) || isLoginOrigin(hostname)) {
    return undefined
  }
  return `${LOGIN_PREFIX}${hostname}`
}

/**
 * `Domain` attribute that lets the sign-in origin write the session cookie for
 * the product origin as well. Loopback stays host-only because browsers reject
 * a `Domain` attribute there (and cookies already ignore ports).
 */
export function authCookieDomain(hostname: string): string | undefined {
  if (isLoopback(hostname)) {
    return undefined
  }
  return productHostnameFor(hostname) ?? hostname
}

function isLoopback(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost'
}
