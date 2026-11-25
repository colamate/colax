import { describe, expect, it } from 'vitest'

import { apiBaseFor } from '../src/client/api-base.js'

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
