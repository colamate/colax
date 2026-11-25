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

  it('bumps every plugin to 0.1.0', () => {
    for (const name of plugins) {
      const pkg = JSON.parse(readFileSync(resolve(pluginsRoot, name, 'package.json'), 'utf8')) as {
        version: string
      }
      expect(pkg.version, `${name} 版本应为 0.1.0`).toBe('0.1.0')
    }
  })
})
