/**
 * @name desktop-release.test.ts
 * @description 桌面端 GitHub Release 测试：产物收集脚本与发布工作流关键配置。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import { expectedReleaseAssets } from '@root/scripts/verify-production.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const collectScript = resolve(repoRoot, 'apps/hola/scripts/collect-release-artifacts.mjs')
const workflowPath = resolve(repoRoot, '.github/workflows/desktop-release.yml')
const tempRoots: string[] = []

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'hola-release-test-'))
  tempRoots.push(root)
  return root
}

describe('desktop GitHub release', () => {
  it('collects only installer bundles and normalizes names', () => {
    const root = tempRoot()
    const bundleDir = join(root, 'bundle')
    const outputDir = join(root, 'out')
    const fixtures: Record<string, string> = {
      'dmg/Hola_1.2.3_aarch64.dmg': 'unified-dmg',
      'dmg/Hola Online_1.2.3_aarch64.dmg': 'online-dmg',
      'nsis/Hola_1.2.3_x64-setup.exe': 'windows',
      'deb/Hola_1.2.3_amd64.deb': 'linux-deb',
      'appimage/Hola_1.2.3_amd64.AppImage': 'linux-appimage',
      'macos/Hola.app/Contents/Resources/node-pty/OpenConsole.exe': 'nested-resource',
      'nsis/OpenConsole.exe': 'nested-tool',
    }
    for (const [relative, content] of Object.entries(fixtures)) {
      const target = join(bundleDir, relative)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, content)
    }

    execFileSync(process.execPath, [collectScript, bundleDir, outputDir], { stdio: 'pipe' })

    expect(existsSync(join(outputDir, 'Hola_1.2.3_aarch64.dmg'))).toBe(true)
    expect(existsSync(join(outputDir, 'Hola-Online_1.2.3_aarch64.dmg'))).toBe(true)
    expect(existsSync(join(outputDir, 'Hola_1.2.3_x64-setup.exe'))).toBe(true)
    expect(existsSync(join(outputDir, 'Hola_1.2.3_amd64.deb'))).toBe(true)
    expect(existsSync(join(outputDir, 'Hola_1.2.3_amd64.AppImage'))).toBe(true)
    expect(existsSync(join(outputDir, 'OpenConsole.exe'))).toBe(false)
  })

  it('收集结果与生产验证期望的 6 个安装包名称完全一致', () => {
    const root = tempRoot()
    const bundleDir = join(root, 'bundle')
    const outputDir = join(root, 'out')
    const fixtures = [
      'dmg/Hola_1.2.3_aarch64.dmg',
      'dmg/Hola Online_1.2.3_aarch64.dmg',
      'nsis/Hola_1.2.3_x64-setup.exe',
      'nsis/Hola Online_1.2.3_x64-setup.exe',
      'deb/Hola_1.2.3_amd64.deb',
      'deb/Hola Online_1.2.3_amd64.deb',
    ]
    for (const relative of fixtures) {
      const target = join(bundleDir, relative)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, relative)
    }

    execFileSync(process.execPath, [collectScript, bundleDir, outputDir], { stdio: 'pipe' })

    const collected = readdirSync(outputDir)
    const expected = expectedReleaseAssets('1.2.3')
    expect(collected).toHaveLength(expected.length)
    expect(new Set(collected)).toEqual(new Set(expected))
  })

  it('keeps previously collected packages when a second build writes to the same output', () => {
    const root = tempRoot()
    const firstDir = join(root, 'first')
    const secondDir = join(root, 'second')
    const outputDir = join(root, 'out')
    mkdirSync(join(firstDir, 'dmg'), { recursive: true })
    mkdirSync(join(secondDir, 'dmg'), { recursive: true })
    writeFileSync(join(firstDir, 'dmg/Hola_1.2.3_aarch64.dmg'), 'unified')
    writeFileSync(join(secondDir, 'dmg/Hola Online_1.2.3_aarch64.dmg'), 'online')

    execFileSync(process.execPath, [collectScript, firstDir, outputDir], { stdio: 'pipe' })
    execFileSync(process.execPath, [collectScript, secondDir, outputDir], { stdio: 'pipe' })

    expect(readFileSync(join(outputDir, 'Hola_1.2.3_aarch64.dmg'), 'utf8')).toBe('unified')
    expect(readFileSync(join(outputDir, 'Hola-Online_1.2.3_aarch64.dmg'), 'utf8')).toBe('online')
  })

  it('fails when no installer packages are present', () => {
    const root = tempRoot()
    const bundleDir = join(root, 'empty-bundle')
    mkdirSync(bundleDir, { recursive: true })
    expect(() =>
      execFileSync(process.execPath, [collectScript, bundleDir, join(root, 'out')], {
        stdio: 'pipe',
      }),
    ).toThrow()
  })

  it('defines multi-platform desktop release workflow and tag triggers', () => {
    const workflow = readFileSync(workflowPath, 'utf8')
    expect(workflow).toContain("      - 'v*'")
    expect(workflow).toContain('workflow_dispatch')
    expect(workflow).toContain('macos-latest')
    expect(workflow).toContain('windows-latest')
    expect(workflow).toContain('ubuntu-22.04')
    expect(workflow).toContain('build:desktop')
    expect(workflow).toContain('build:desktop:online')
    expect(workflow).toContain('collect-release-artifacts.mjs')
    expect(workflow.match(/collect-release-artifacts\.mjs/g)?.length).toBeGreaterThanOrEqual(2)
    expect(workflow).toContain('gh release upload')
    expect(workflow).toContain('SHA256SUMS.txt')
    expect(workflow).toContain('--repo "$REPO"')
  })

  it('ad-hoc signs macOS app bundles so downloaded DMGs are not reported as damaged', () => {
    const config = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/hola/src-tauri/tauri.macos.conf.json'), 'utf8'),
    ) as { bundle?: { macOS?: { signingIdentity?: string } } }
    expect(config.bundle?.macOS?.signingIdentity).toBe('-')

    const workflow = readFileSync(workflowPath, 'utf8')
    expect(workflow.match(/codesign --verify --deep --strict/g)?.length).toBeGreaterThanOrEqual(2)
    expect(workflow).toContain("if: runner.os == 'macOS'")
  })

  it('declares platform bundle targets and cross-platform pnpm runner', () => {
    const configs: Array<[string, string[]]> = [
      ['apps/hola/src-tauri/tauri.macos.conf.json', ['app', 'dmg']],
      ['apps/hola/src-tauri/tauri.windows.conf.json', ['nsis']],
      ['apps/hola/src-tauri/tauri.linux.conf.json', ['deb']],
    ]
    for (const [relative, targets] of configs) {
      const config = JSON.parse(readFileSync(resolve(repoRoot, relative), 'utf8')) as {
        bundle?: { targets?: string[] }
      }
      expect(config.bundle?.targets).toEqual(targets)
    }
    for (const relative of [
      'apps/hola/src-tauri/tauri.conf.json',
      'apps/hola/src-tauri/tauri.online.conf.json',
    ]) {
      const config = JSON.parse(readFileSync(resolve(repoRoot, relative), 'utf8')) as {
        bundle?: { targets?: string[] }
      }
      expect(config.bundle?.targets).toBeUndefined()
    }
    const prepare = readFileSync(
      resolve(repoRoot, 'apps/hola/scripts/prepare-desktop-runtime.mjs'),
      'utf8',
    )
    const online = readFileSync(resolve(repoRoot, 'apps/hola/scripts/build-web-online.mjs'), 'utf8')
    expect(prepare).toContain('pnpmInvocation')
    expect(online).toContain('pnpmInvocation')
    expect(prepare).not.toContain("run('pnpm'")
    expect(online).not.toContain("spawnSync('pnpm'")
  })
})
