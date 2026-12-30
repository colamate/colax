/**
 * @name prune-desktop-runtime.test.ts
 * @description 桌面运行时精简规则与计划生成测试，覆盖 P0～P2 删除边界与 Server 依赖去重。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

interface PruneApi {
  shouldPrunePackage: (name: string) => boolean
  isDevArtifact: (relativePath: string) => boolean
  isForeignPlatformArtifact: (relativePath: string, platform: string, arch: string) => boolean
  collectPrunePlan: (runtimeDir: string) => { paths: string[]; bytes: number }
  pruneRuntime: (runtimeDir: string) => {
    prune: { paths: number; bytes: number }
    dedupe: { paths: number; bytes: number }
  }
  collectServerDedupePlan: (runtimeDir: string) => { paths: string[]; bytes: number }
  applyPrunePlan: (plan: { paths: string[] }) => number
  slimNodeBinary: (
    nodePath: string,
    platform?: string,
  ) => { before: number; after: number; slimmed: boolean }
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const scriptUrl = pathToFileURL(
  resolve(repoRoot, 'apps/hola/scripts/prune-desktop-runtime.mjs'),
).href
const prune = (await import(scriptUrl)) as PruneApi
const tempRoots: string[] = []

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'hola-prune-test-'))
  tempRoots.push(root)
  return root
}

function writeFixture(root: string, rel: string, content = 'x'.repeat(128)): string {
  const target = join(root, rel)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
  return target
}

describe('prune-desktop-runtime', () => {
  it('prunes unused upstream packages but preserves SDK core packages', () => {
    expect(prune.shouldPrunePackage('@deepseek-ai/libreoffice-kit')).toBe(true)
    expect(prune.shouldPrunePackage('@deepseek-ai/libreoffice-kit-wasm')).toBe(true)
    expect(prune.shouldPrunePackage('@deepseek-ai/libreoffice-kit-darwin-arm64')).toBe(true)
    expect(prune.shouldPrunePackage('sherpa-onnx-darwin-arm64')).toBe(true)
    expect(prune.shouldPrunePackage('@deepseek-ai/dsh-experimental-inspector-profile')).toBe(true)
    expect(prune.shouldPrunePackage('@deepseek-ai/dsh-web-frontend')).toBe(true)
    expect(prune.shouldPrunePackage('@deepseek-ai/dsh-web-app')).toBe(true)

    expect(prune.shouldPrunePackage('@deepseek-ai/dsh')).toBe(false)
    expect(prune.shouldPrunePackage('@deepseek-ai/dsh-base')).toBe(false)
    expect(prune.shouldPrunePackage('@deepseek-ai/dsh-sdk-app')).toBe(false)
    expect(prune.shouldPrunePackage('@deepseek-ai/dsh-office-kit')).toBe(false)
    expect(prune.shouldPrunePackage('@colax/session-persistence-sqlite')).toBe(false)
    expect(prune.shouldPrunePackage('node-pty')).toBe(false)
  })

  it('classifies dev artifacts and foreign platform outputs', () => {
    expect(prune.isDevArtifact('node_modules/a/lib/index.js.map')).toBe(true)
    expect(prune.isDevArtifact('node_modules/a/lib/index.d.ts')).toBe(true)
    expect(prune.isDevArtifact('node_modules/a/README.md')).toBe(true)
    expect(prune.isDevArtifact('node_modules/a/prebuilds/win32-x64/conpty.pdb')).toBe(true)
    expect(prune.isDevArtifact('node_modules/a/lib/index.js')).toBe(false)
    expect(prune.isDevArtifact('node_modules/a/lib/index.wasm')).toBe(false)

    expect(
      prune.isForeignPlatformArtifact(
        'node_modules/node-pty/prebuilds/win32-x64',
        'darwin',
        'arm64',
      ),
    ).toBe(true)
    expect(
      prune.isForeignPlatformArtifact('node_modules/@img/sharp-win32-x64/lib', 'darwin', 'arm64'),
    ).toBe(true)
    expect(
      prune.isForeignPlatformArtifact(
        'node_modules/@img/sharp-libvips-darwin-arm64',
        'darwin',
        'arm64',
      ),
    ).toBe(false)
  })

  it('builds a safe prune plan that keeps runtime entry files', () => {
    const root = tempRoot()
    writeFixture(
      root,
      'node_modules/@deepseek-ai/libreoffice-kit-wasm/package.json',
      JSON.stringify({ name: '@deepseek-ai/libreoffice-kit-wasm', version: '0.2.3' }),
    )
    writeFixture(
      root,
      'node_modules/@deepseek-ai/libreoffice-kit-wasm/assets/dsoffice.wasm',
      'a'.repeat(512),
    )
    writeFixture(root, 'node_modules/node-pty/prebuilds/win32-x64/conpty.pdb')
    writeFixture(
      root,
      'node_modules/@deepseek-ai/dsh/package.json',
      JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.2.2-rc.5' }),
    )
    const entry = writeFixture(root, 'node_modules/@deepseek-ai/dsh/lib/index.js')
    writeFixture(root, 'node_modules/@deepseek-ai/dsh/lib/index.js.map')
    writeFixture(root, 'node_modules/@deepseek-ai/dsh/src/index.ts')
    writeFixture(root, 'node_modules/@deepseek-ai/dsh/lib/index.d.ts')
    writeFixture(root, 'node_modules/@deepseek-ai/dsh/README.md')
    const keep = writeFixture(root, 'node_modules/@deepseek-ai/dsh-base/lib/index.js')

    const plan = prune.collectPrunePlan(root)
    expect(plan.bytes).toBeGreaterThan(512)
    expect(prune.applyPrunePlan(plan)).toBe(plan.paths.length)
    expect(existsSync(entry)).toBe(true)
    expect(existsSync(keep)).toBe(true)
    expect(existsSync(join(root, 'node_modules/@deepseek-ai/libreoffice-kit-wasm'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/node-pty/prebuilds/win32-x64'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/@deepseek-ai/dsh/src'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/@deepseek-ai/dsh/lib/index.js.map'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/@deepseek-ai/dsh/lib/index.d.ts'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/@deepseek-ai/dsh/README.md'))).toBe(false)
  })

  it('removes dangling bin symlinks left by pruned packages', () => {
    const root = tempRoot()
    mkdirSync(join(root, 'node_modules/.bin'), { recursive: true })
    symlinkSync(
      '../@deepseek-ai/libreoffice-kit/bin/dsoffice',
      join(root, 'node_modules/.bin/dsoffice'),
    )
    symlinkSync('../@deepseek-ai/dsh/lib/bin.js', join(root, 'node_modules/.bin/dsh'))
    writeFixture(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js')

    const plan = prune.collectPrunePlan(root)
    expect(plan.paths.some((path) => path.endsWith('.bin/dsoffice'))).toBe(true)
    expect(prune.applyPrunePlan(plan)).toBeGreaterThanOrEqual(1)
    expect(existsSync(join(root, 'node_modules/.bin/dsoffice'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/.bin/dsh'))).toBe(true)
  })

  it('cleans bin symlinks that become dangling after package pruning', () => {
    const root = tempRoot()
    writeFixture(
      root,
      'node_modules/@deepseek-ai/libreoffice-kit/package.json',
      JSON.stringify({ name: '@deepseek-ai/libreoffice-kit', version: '0.2.3' }),
    )
    writeFixture(root, 'node_modules/@deepseek-ai/libreoffice-kit/lib/cli.js')
    mkdirSync(join(root, 'node_modules/.bin'), { recursive: true })
    symlinkSync(
      '../@deepseek-ai/libreoffice-kit/lib/cli.js',
      join(root, 'node_modules/.bin/dsoffice'),
    )

    prune.pruneRuntime(root)
    expect(existsSync(join(root, 'node_modules/.bin/dsoffice'))).toBe(false)
    expect(existsSync(join(root, 'node_modules/@deepseek-ai/libreoffice-kit'))).toBe(false)
  })

  it('dedupes only server dependencies with an identical version in the shared tree', () => {
    const root = tempRoot()
    writeFixture(
      root,
      'node_modules/zod/package.json',
      JSON.stringify({ name: 'zod', version: '4.6.7' }),
    )
    writeFixture(root, 'node_modules/zod/index.js')
    writeFixture(
      root,
      'server/node_modules/zod/package.json',
      JSON.stringify({ name: 'zod', version: '4.6.7' }),
    )
    const serverZod = writeFixture(root, 'server/node_modules/zod/index.js')
    writeFixture(
      root,
      'server/node_modules/fastify/package.json',
      JSON.stringify({ name: 'fastify', version: '5.12.8' }),
    )
    const serverFastify = writeFixture(root, 'server/node_modules/fastify/index.js')

    mkdirSync(join(root, 'server/node_modules/.bin'), { recursive: true })
    symlinkSync('../zod/bin.js', join(root, 'server/node_modules/.bin/zod'))
    writeFixture(root, 'server/node_modules/zod/bin.js')

    const report = prune.pruneRuntime(root)
    expect(report.dedupe.paths).toBe(1)
    expect(existsSync(serverZod)).toBe(false)
    expect(existsSync(serverFastify)).toBe(true)
    expect(existsSync(join(root, 'server/node_modules/.bin/zod'))).toBe(false)
  })

  it('skips node binary slimming on unsupported platforms', () => {
    const root = tempRoot()
    const binary = writeFixture(root, 'bin/node', 'fake-node')
    const result = prune.slimNodeBinary(binary, 'win32')
    expect(result.slimmed).toBe(false)
    expect(result.before).toBe(result.after)
  })
})
