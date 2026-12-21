/**
 * @name hop.test.ts
 * @description 自动化测试：isBounce
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { createHop, isBounce, isSameOrigin } from '../src/client/hop.js'

const PORTAL = 'http://127.0.0.1:4517'
const HOST_A = 'http://127.0.0.1:50455'
const HOST_B = 'http://127.0.0.1:50467'
const NOW = 1_700_000_000_000
const WINDOW = 15_000

describe('isBounce', () => {
  it('allows a first automatic redirect when nothing was recorded', () => {
    expect(isBounce(undefined, PORTAL, HOST_A, NOW, WINDOW)).toBe(false)
  })

  it('allows the forward hop portal → user Host', () => {
    const hop = createHop(PORTAL, HOST_A, NOW)
    expect(isBounce(hop, PORTAL, HOST_A, NOW + 1, WINDOW)).toBe(false)
  })

  it('refuses the mirror hop user Host → portal', () => {
    const hop = createHop(PORTAL, HOST_A, NOW)
    expect(isBounce(hop, HOST_A, PORTAL, NOW + 1_000, WINDOW)).toBe(true)
  })

  it('allows the reverse hop once the window has expired', () => {
    const hop = createHop(PORTAL, HOST_A, NOW)
    expect(isBounce(hop, HOST_A, PORTAL, NOW + WINDOW, WINDOW)).toBe(false)
    expect(isBounce(hop, HOST_A, PORTAL, NOW + WINDOW + 1, WINDOW)).toBe(false)
  })

  it('never treats a hop to a third Host as a bounce', () => {
    const hop = createHop(HOST_B, HOST_A, NOW)
    expect(isBounce(hop, HOST_A, PORTAL, NOW + 1, WINDOW)).toBe(false)
  })

  it('never treats the same direction as a bounce', () => {
    const hop = createHop(PORTAL, HOST_A, NOW)
    expect(isBounce(hop, PORTAL, HOST_A, NOW + 1, WINDOW)).toBe(false)
  })

  it('ignores a hop stamped in the future (clock skew)', () => {
    const hop = createHop(PORTAL, HOST_A, NOW + 5_000)
    expect(isBounce(hop, HOST_A, PORTAL, NOW, WINDOW)).toBe(false)
  })
})

describe('isSameOrigin', () => {
  it('detects a redirect that would reload the current page', () => {
    expect(isSameOrigin(HOST_A, HOST_A)).toBe(true)
    expect(isSameOrigin(HOST_A, PORTAL)).toBe(false)
  })
})
