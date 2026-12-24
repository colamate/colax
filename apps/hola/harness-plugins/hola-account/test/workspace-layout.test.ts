/**
 * @name workspace-layout.test.ts
 * @description 自动化测试：Hola workspace layout
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..')

/**
 * 全仓统一版本号的包清单：根 `package.json` 为唯一事实源，其余必须与之完全一致。
 * Tauri 的产品版本取自 `tauri.conf.json`，一并锁定。
 */
const VERSIONED_FILES = [
  'package.json',
  'packages/config/package.json',
  'apps/server/package.json',
  'apps/manager/package.json',
  'apps/hola/package.json',
  'apps/website/package.json',
  'apps/hola/harness-plugins/hola-account/package.json',
  'apps/hola/harness-plugins/hola-brand/package.json',
  'apps/hola/harness-plugins/hola-host/package.json',
  'apps/hola/harness-plugins/chat-stream-bridge/package.json',
  'apps/hola/harness-plugins/session-persistence-mysql/package.json',
  'apps/hola/harness-plugins/session-persistence-sqlite/package.json',
  'packages/contracts/package.json',
  'packages/desktop-runtime/package.json',
  'apps/hola/src-tauri/tauri.conf.json',
  'apps/hola/src-tauri/tauri.online.conf.json',
]

function readVersion(relativePath: string): string {
  const pkg = JSON.parse(readFileSync(resolve(repoRoot, relativePath), 'utf8')) as {
    version: string
  }
  return pkg.version
}

describe('Hola workspace layout', () => {
  it('keeps all harness plugins under apps/hola', () => {
    const pluginsRoot = resolve(repoRoot, 'apps/hola/harness-plugins')
    for (const name of [
      'hola-account',
      'hola-brand',
      'hola-host',
      'chat-stream-bridge',
      'session-persistence-mysql',
      'session-persistence-sqlite',
    ]) {
      expect(
        existsSync(resolve(pluginsRoot, name, 'package.json')),
        `${name} 应位于 apps/hola/harness-plugins`,
      ).toBe(true)
    }
    expect(existsSync(resolve(repoRoot, 'packages/harness-plugins')), '旧插件目录应已移除').toBe(
      false,
    )
  })

  it('全仓版本号统一：所有包与根 package.json 完全一致', () => {
    const rootVersion = readVersion('package.json')
    expect(rootVersion, '根版本号格式应为 x.y.z').toMatch(/^\d+\.\d+\.\d+$/)
    for (const file of VERSIONED_FILES) {
      expect(readVersion(file), `${file} 必须与根版本 ${rootVersion} 一致`).toBe(rootVersion)
    }
    const cargo = readFileSync(resolve(repoRoot, 'apps/hola/src-tauri/Cargo.toml'), 'utf8')
    expect(cargo, `Cargo.toml 版本必须与根版本 ${rootVersion} 一致`).toContain(
      `version = "${rootVersion}"`,
    )
  })
})
