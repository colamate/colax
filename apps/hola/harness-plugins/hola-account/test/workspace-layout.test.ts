/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..')
const pluginsRoot = resolve(repoRoot, 'apps/hola/harness-plugins')
const plugins = ['hola-account', 'hola-brand', 'hola-host', 'session-persistence-mysql']

describe('Hola workspace layout', () => {
  it('keeps all harness plugins under apps/hola', () => {
    for (const name of plugins) {
      expect(
        existsSync(resolve(pluginsRoot, name, 'package.json')),
        `${name} 应位于 apps/hola/harness-plugins`,
      ).toBe(true)
    }
    expect(existsSync(resolve(repoRoot, 'packages/harness-plugins')), '旧插件目录应已移除').toBe(
      false,
    )
  })

  it('keeps every plugin at or above the 0.1.0 placement baseline', () => {
    const expected: Record<string, string> = {
      // Bumped independently since the placement move (see §16 version rules).
      'hola-account': '0.4.0',
      'hola-brand': '0.2.0',
      'session-persistence-mysql': '0.2.0',
    }

    for (const name of plugins) {
      const pkg = JSON.parse(readFileSync(resolve(pluginsRoot, name, 'package.json'), 'utf8')) as {
        version: string
      }
      expect(pkg.version, `${name} 版本应为 ${expected[name] ?? '0.1.0'}`).toBe(
        expected[name] ?? '0.1.0',
      )
    }
  })
})
