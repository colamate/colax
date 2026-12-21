/**
 * @name build.mjs
 * @description Build the two halves of a client-capable DSH plugin package.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Build the two halves of a client-capable DSH plugin package.
 *
 * The node half is ordinary ESM. The browser half must travel as a script that
 * registers a factory on the host's `window.__ModuleLoader__` queue: the shell
 * materializes it lazily and resolves `require(...)` against the platform
 * module table. `dsh`'s own packages are produced by an in-repo tsdown preset;
 * outside that repository the documented contract is the emitted form, so this
 * script wraps an esbuild CJS bundle in the same registration call.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const lib = resolve(root, 'lib')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))

/** Modules the shell seeds in its platform table; every other import is bundled. */
const PLATFORM_EXTERNALS = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']

await mkdir(lib, { recursive: true })

await build({
  entryPoints: [resolve(root, 'src/index.ts')],
  outfile: resolve(lib, 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  sourcemap: true,
})

const bodyFile = resolve(lib, 'client.body.js')

await build({
  entryPoints: [resolve(root, 'src/client/index.tsx')],
  outfile: bodyFile,
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  external: PLATFORM_EXTERNALS,
  sourcemap: 'inline',
})

const body = await readFile(bodyFile, 'utf8')
const wrapped = `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory:require=>{var module={exports:{}};var exports=module.exports;Object.defineProperty(exports,Symbol.toStringTag,{value:\`Module\`});${body}\nreturn module.exports}});\n`

await writeFile(resolve(lib, 'client.js'), wrapped)
await rm(bodyFile)
console.log(`[${pkg.name}] built lib/index.js and lib/client.js`)
