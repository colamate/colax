/**
 * @name api-base.test.ts
 * @description 自动化测试：apiBaseFor
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  AUTH_COOKIE_MAX_AGE_SECONDS,
  apiBaseFor,
  authCookieDomain,
  isLoginOrigin,
  loginHostnameFor,
  productHostnameFor,
  usesSharedOrigin,
} from '../src/client/api-base.js'

describe('apiBaseFor', () => {
  it('keeps the direct Server address for loopback development', () => {
    expect(apiBaseFor('127.0.0.1')).toBe('http://127.0.0.1:3000')
    expect(apiBaseFor('localhost')).toBe('http://127.0.0.1:3000')
  })

  it('uses the same-origin nginx proxy on deployed domains', () => {
    expect(apiBaseFor('local.hola.colajs.com')).toBe('/colax-api')
    expect(apiBaseFor('hola.colajs.com')).toBe('/colax-api')
    expect(apiBaseFor('test.hola.colajs.com')).toBe('/colax-api')
  })

  it('does not use the old product domain', () => {
    expect(apiBaseFor('x.colajs.com')).toBe('/colax-api')
  })
})

describe('AUTH_COOKIE_MAX_AGE_SECONDS', () => {
  it('expires the product auth cookie one day after sign-in', () => {
    expect(AUTH_COOKIE_MAX_AGE_SECONDS).toBe(24 * 60 * 60)
  })
})

describe('usesSharedOrigin', () => {
  it('keeps loopback on per-user Host ports', () => {
    expect(usesSharedOrigin('127.0.0.1')).toBe(false)
    expect(usesSharedOrigin('localhost')).toBe(false)
  })

  it('keeps deployed domains on one origin so the proxy can route', () => {
    expect(usesSharedOrigin('local.hola.colajs.com')).toBe(true)
    expect(usesSharedOrigin('hola.colajs.com')).toBe(true)
    expect(usesSharedOrigin('test.hola.colajs.com')).toBe(true)
  })
})

describe('sign-in origin split', () => {
  it('recognises the dedicated login authority', () => {
    expect(isLoginOrigin('login.local.hola.colajs.com')).toBe(true)
    expect(isLoginOrigin('login.hola.colajs.com')).toBe(true)
    expect(isLoginOrigin('login.test.hola.colajs.com')).toBe(true)
    expect(isLoginOrigin('local.hola.colajs.com')).toBe(false)
    expect(isLoginOrigin('hola.colajs.com')).toBe(false)
    // Loopback keeps the flat layout: the gate is just another port.
    expect(isLoginOrigin('127.0.0.1')).toBe(false)
    expect(isLoginOrigin('localhost')).toBe(false)
  })

  it('maps between the product and login hostnames', () => {
    expect(productHostnameFor('login.local.hola.colajs.com')).toBe('local.hola.colajs.com')
    expect(productHostnameFor('login.hola.colajs.com')).toBe('hola.colajs.com')
    expect(productHostnameFor('local.hola.colajs.com')).toBeUndefined()
    expect(productHostnameFor('127.0.0.1')).toBeUndefined()

    expect(loginHostnameFor('local.hola.colajs.com')).toBe('login.local.hola.colajs.com')
    expect(loginHostnameFor('hola.colajs.com')).toBe('login.hola.colajs.com')
    expect(loginHostnameFor('login.hola.colajs.com')).toBeUndefined()
    expect(loginHostnameFor('127.0.0.1')).toBeUndefined()
  })

  it('shares the session cookie across the login and product origins', () => {
    expect(authCookieDomain('login.local.hola.colajs.com')).toBe('local.hola.colajs.com')
    expect(authCookieDomain('local.hola.colajs.com')).toBe('local.hola.colajs.com')
    expect(authCookieDomain('login.hola.colajs.com')).toBe('hola.colajs.com')
    expect(authCookieDomain('hola.colajs.com')).toBe('hola.colajs.com')
    // Browsers reject a Domain attribute for loopback, where ports already share cookies.
    expect(authCookieDomain('127.0.0.1')).toBeUndefined()
    expect(authCookieDomain('localhost')).toBeUndefined()
  })
})
