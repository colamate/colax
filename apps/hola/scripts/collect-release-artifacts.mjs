/**
 * @name collect-release-artifacts.mjs
 * @description 收集 Hola 桌面端构建产物并规范命名，供 GitHub Actions 上传 Release。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const holaDir = resolve(scriptDir, '..')
const repoRoot = resolve(holaDir, '../..')
const bundleDir = process.argv[2]
  ? resolve(process.argv[2])
  : resolve(holaDir, 'src-tauri/target/release/bundle')
const outputDir = process.argv[3]
  ? resolve(process.argv[3])
  : resolve(repoRoot, 'release-artifacts')
const PACKAGE_EXTENSIONS = new Set(['.dmg', '.msi', '.deb', '.appimage', '.rpm'])
const BUNDLE_DIRECTORIES = ['dmg', 'nsis', 'msi', 'deb', 'appimage', 'rpm']

/** 仅接受 NSIS 安装器（`*-setup.exe`），避免把运行时自带的 OpenConsole.exe 等工具当成安装包。 */
function isInstallerFile(filePath) {
  const extension = extensionOf(filePath)
  if (extension === '.exe') return /-setup\.exe$/i.test(filePath)
  return PACKAGE_EXTENSIONS.has(extension)
}

function collectFiles(directory, files = []) {
  if (!existsSync(directory)) return files
  for (const entry of readdirSync(directory)) {
    const fullPath = join(directory, entry)
    const info = statSync(fullPath)
    if (info.isDirectory()) {
      collectFiles(fullPath, files)
    } else if (isInstallerFile(entry)) {
      files.push(fullPath)
    }
  }
  return files
}

function extensionOf(name) {
  const index = name.lastIndexOf('.')
  return index < 0 ? '' : name.slice(index).toLowerCase()
}

function normalizeName(filePath) {
  const name = filePath.split(/[\\/]/).pop() ?? ''
  return name.replace(/\s+/g, '-')
}

const files = BUNDLE_DIRECTORIES.flatMap((directory) => collectFiles(join(bundleDir, directory)))
if (files.length === 0) {
  console.error(`[release-artifacts] no desktop packages found under ${bundleDir}`)
  process.exit(1)
}

// 保留同一目录中先前构建平台已收集的产物：Tauri 第二次构建会清理 bundle 子目录。
mkdirSync(outputDir, { recursive: true })
const seen = new Set()
const collected = []
for (const source of files) {
  const name = normalizeName(source)
  let targetName = name
  let duplicateIndex = 2
  while (seen.has(targetName)) {
    const ext = extensionOf(name)
    targetName = `${name.slice(0, name.length - ext.length)}-${duplicateIndex}${ext}`
    duplicateIndex += 1
  }
  seen.add(targetName)
  const target = join(outputDir, targetName)
  copyFileSync(source, target)
  collected.push(targetName)
  console.log(`[release-artifacts] ${source} -> ${target}`)
}
console.log(`[release-artifacts] collected ${collected.length} file(s) into ${outputDir}`)
