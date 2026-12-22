/**
 * @name fs.service.test.ts
 * @description 自动化测试：本机目录列举服务
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { listDirectories } from '@widget/openbot/fs/fs.service.js'

let root = ''

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'colax-fs-'))
  await mkdir(join(root, 'beta'))
  await mkdir(join(root, 'alpha'))
  await mkdir(join(root, '.hidden'))
  await writeFile(join(root, 'readme.txt'), 'hi')
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

async function errorCode(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise
    return undefined
  } catch (caught) {
    return (caught as { code?: string }).code
  }
}

describe('本机目录列举服务', () => {
  it('列出可见子目录并按名称排序，返回父目录与主目录', async () => {
    const resolvedRoot = await realpath(root)
    const result = await listDirectories(root)
    expect(result.path).toBe(resolvedRoot)
    expect(result.parent).toBe(dirname(resolvedRoot))
    expect(result.home).toEqual(expect.any(String))
    expect(result.directories.map((entry) => entry.name)).toEqual(['alpha', 'beta'])
    expect(result.directories[0]?.path).toBe(join(resolvedRoot, 'alpha'))
  })

  it('拒绝相对路径、不存在的目录与文件路径', async () => {
    expect(await errorCode(listDirectories('relative/path'))).toBe('FS_PATH_NOT_ABSOLUTE')
    expect(await errorCode(listDirectories(join(root, 'missing')))).toBe('FS_DIRECTORY_NOT_FOUND')
    expect(await errorCode(listDirectories(join(root, 'readme.txt')))).toBe('FS_NOT_DIRECTORY')
  })
})
