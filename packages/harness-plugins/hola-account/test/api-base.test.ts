import { describe, expect, it } from 'vitest'

import { apiBaseFor, usesSharedOrigin } from '../src/client/api-base.js'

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
