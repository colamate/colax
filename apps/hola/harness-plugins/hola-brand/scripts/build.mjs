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
 *
 * Pass `--watch` to keep esbuild alive and rebuild on every source change.
 * The dsh `client-hmr` host plugin stat-polls `lib/client.js`, so each rebuild
 * is picked up live by every open browser page through `/plugins/events`.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build, context } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const lib = resolve(root, 'lib')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const watch = process.argv.includes('--watch')

/** Modules the shell seeds in its platform table; every other import is bundled. */
const PLATFORM_EXTERNALS = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']

const nodeOptions = {
  entryPoints: [resolve(root, 'src/index.ts')],
  outfile: resolve(lib, 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  sourcemap: true,
}

const bodyFile = resolve(lib, 'client.body.js')
const clientJs = resolve(lib, 'client.js')

const clientOptions = {
  entryPoints: [resolve(root, 'src/client/index.tsx')],
  outfile: bodyFile,
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  external: PLATFORM_EXTERNALS,
  sourcemap: 'inline',
}

/** esbuild emits a raw CJS bundle; dsh expects a `__ModuleLoader__.load()` registration. */
function wrap(body) {
  return `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory:require=>{var module={exports:{}};var exports=module.exports;Object.defineProperty(exports,Symbol.toStringTag,{value:\`Module\`});${body}\nreturn module.exports}});\n`
}

async function publishClient() {
  const body = await readFile(bodyFile, 'utf8')
  await writeFile(clientJs, wrap(body))
  await rm(bodyFile, { force: true })
}

await mkdir(lib, { recursive: true })

if (watch) {
  const wrapOnEnd = {
    name: 'wrap-module-loader',
    setup(buildApi) {
      buildApi.onEnd(async (result) => {
        if (result.errors.length > 0) return
        try {
          await publishClient()
          console.log(`[${pkg.name}] rebuilt lib/client.js`)
        } catch (error) {
          console.error(`[${pkg.name}] wrapper failed`, error)
        }
      })
    },
  }

  const nodeCtx = await context(nodeOptions)
  const clientCtx = await context({ ...clientOptions, plugins: [wrapOnEnd] })
  await nodeCtx.watch()
  await clientCtx.watch()

  const shutdown = async () => {
    await clientCtx.dispose()
    await nodeCtx.dispose()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  console.log(`[${pkg.name}] watching src/ (rebuilds lib/client.js for dsh client-hmr)`)
} else {
  await build(nodeOptions)
  await build(clientOptions)
  await publishClient()
  console.log(`[${pkg.name}] built lib/index.js and lib/client.js`)
}
