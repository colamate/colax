/**
 * @name rewrite-import-aliases.mjs
 * @description 将 tsc 产物中的 tsconfig paths 别名改写为相对路径，保证 Node ESM 可解析。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

const cwd = process.cwd()
const tsconfigPath = resolve(cwd, process.argv[2] ?? 'tsconfig.build.json')

async function readJsonConfig(file) {
  return JSON.parse(await readFile(file, 'utf8'))
}

async function loadConfig(file, seen = new Set()) {
  const absolute = resolve(file)
  if (seen.has(absolute)) throw new Error(`Circular tsconfig extends: ${absolute}`)
  seen.add(absolute)
  const own = await readJsonConfig(absolute)
  if (typeof own.extends !== 'string') {
    return { configDir: dirname(absolute), compilerOptions: { ...(own.compilerOptions ?? {}) } }
  }
  const parentPath = own.extends.startsWith('.')
    ? resolve(dirname(absolute), own.extends)
    : resolve(cwd, own.extends)
  const parent = await loadConfig(parentPath, seen)
  return {
    configDir: dirname(absolute),
    compilerOptions: { ...parent.compilerOptions, ...(own.compilerOptions ?? {}) },
  }
}

const { configDir, compilerOptions } = await loadConfig(tsconfigPath)
const paths = compilerOptions.paths ?? {}
const baseUrl = isAbsolute(compilerOptions.baseUrl ?? '.')
  ? (compilerOptions.baseUrl ?? '.')
  : resolve(configDir, compilerOptions.baseUrl ?? '.')
const rootDir = resolve(configDir, compilerOptions.rootDir ?? '.')
const outDir = resolve(configDir, compilerOptions.outDir ?? 'dist')

const aliases = Object.entries(paths).map(([pattern, substitutions]) => {
  const star = pattern.indexOf('*')
  const prefix = star === -1 ? pattern : pattern.slice(0, star)
  const suffix = star === -1 ? '' : pattern.slice(star + 1)
  return {
    prefix,
    suffix,
    wildcard: star !== -1,
    targets: substitutions.map((target) => resolve(baseUrl, target)),
  }
})
aliases.sort((a, b) => b.prefix.length - a.prefix.length)

const specifierPattern = /(?<![\w.])(from\s+|import\s*\(\s*|import\s+)(['"])([^'"]+)\2/g

function rewriteSpecifier(file, specifier) {
  const alias = aliases.find((candidate) => {
    if (!specifier.startsWith(candidate.prefix) || !specifier.endsWith(candidate.suffix))
      return false
    if (!candidate.wildcard) return specifier === candidate.prefix
    return specifier.length >= candidate.prefix.length + candidate.suffix.length
  })
  if (!alias) return specifier

  const middle = specifier.slice(alias.prefix.length, specifier.length - alias.suffix.length)
  const targetTemplate = alias.targets[0]
  if (targetTemplate === undefined) return specifier
  const targetSource = targetTemplate.replace('*', middle)
  const relativeToRoot = relative(rootDir, targetSource)
  if (relativeToRoot.startsWith('..')) {
    throw new Error(`Alias ${specifier} in ${file} points outside rootDir`)
  }
  const targetOutput = join(outDir, relativeToRoot)
  const relativeSpecifier = relative(dirname(file), targetOutput).split(sep).join('/')
  return relativeSpecifier.startsWith('.') ? relativeSpecifier : `./${relativeSpecifier}`
}

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await collectFiles(full)))
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.d.ts')) files.push(full)
  }
  return files
}

const files = await collectFiles(outDir)
let rewritten = 0
for (const file of files) {
  const original = await readFile(file, 'utf8')
  const updated = original.replace(specifierPattern, (match, prefix, quote, specifier) => {
    const next = rewriteSpecifier(file, specifier)
    if (next === specifier) return match
    rewritten += 1
    return `${prefix}${quote}${next}${quote}`
  })
  if (updated !== original) await writeFile(file, updated)
}

console.log(
  `[rewrite-import-aliases] ${rewritten} specifier(s) rewritten in ${files.length} file(s)`,
)
