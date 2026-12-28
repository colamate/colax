/**
 * @name skill.sync.ts
 * @description Skill 物化到用户 DSH skills 目录（桌面本地）与清理/校验。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash, randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { ensureUserDshHome } from '@widget/host/host.service.js'
import { readSkillManifest, type SkillManifest } from '@widget/openbot/assets/skill.manifest.js'
import { assetRuntimeSurface } from '@widget/openbot/assets/asset.runtime.js'

const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Skill 同步结果；失败原因作为状态信息持久化。 */
export interface SkillSyncResult {
  readonly ok: boolean
  readonly status: 'installed' | 'disabled' | 'failed'
  readonly message: string | null
  readonly path: string | null
  readonly checksum: string
}

function assertSafeSkillName(name: string): void {
  if (!SKILL_NAME_PATTERN.test(name)) {
    throw new Error(`非法的 Skill 名称：${name}`)
  }
}

function manifestChecksum(manifest: SkillManifest): string {
  return createHash('sha256')
    .update(JSON.stringify({ content: manifest.content, files: manifest.files }))
    .digest('hex')
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

/**
 * 将 Skill 原子写入 `<DSH_HOME>/skills/<name>/`；禁用时移除目录。
 *
 * @param ownerId 用户 id
 * @param row 技能行（含 name、enabled、manifest）
 * @returns 同步结果（不抛文件错误，由 status 表达）
 * @sideEffect 写文件系统
 */
export async function syncSkillToRuntime(
  ownerId: string,
  row: { name: string; enabled: boolean; manifest?: unknown; config?: unknown },
): Promise<SkillSyncResult> {
  const manifest = readSkillManifest(row)
  const checksum = manifest === null ? '' : manifestChecksum(manifest)
  if (assetRuntimeSurface() === 'cloud') {
    if (!row.enabled) {
      return { ok: true, status: 'disabled', message: null, path: null, checksum }
    }
    if (manifest === null) {
      return {
        ok: false,
        status: 'failed',
        message: 'Skill 缺少可用的指令内容',
        path: null,
        checksum,
      }
    }
    return { ok: true, status: 'installed', message: null, path: null, checksum }
  }
  if (manifest === null) {
    // 历史仅含 config 指令的技能不物化到 DSH，保留现有斜杠命令行为。
    return {
      ok: true,
      status: row.enabled ? 'installed' : 'disabled',
      message: null,
      path: null,
      checksum,
    }
  }
  let home: string
  try {
    assertSafeSkillName(manifest.name)
    home = await ensureUserDshHome(ownerId)
  } catch (error) {
    return {
      ok: false,
      status: 'failed',
      message: error instanceof Error ? error.message : 'Skill 同步失败',
      path: null,
      checksum,
    }
  }
  const skillsRoot = join(home, 'skills')
  const target = join(skillsRoot, manifest.name)
  if (!row.enabled) {
    try {
      await rm(target, { recursive: true, force: true })
      return { ok: true, status: 'disabled', message: null, path: null, checksum }
    } catch (error) {
      return {
        ok: false,
        status: 'failed',
        message: error instanceof Error ? error.message : 'Skill 清理失败',
        path: target,
        checksum,
      }
    }
  }
  const temp = join(skillsRoot, `.tmp-${manifest.name}-${randomUUID()}`)
  const backup = join(skillsRoot, `.old-${manifest.name}-${randomUUID()}`)
  try {
    await mkdir(temp, { recursive: true })
    await writeFile(join(temp, 'SKILL.md'), manifest.content, 'utf8')
    for (const file of manifest.files) {
      const filePath = join(temp, file.path)
      await mkdir(join(filePath, '..'), { recursive: true })
      await writeFile(filePath, file.content, 'utf8')
    }
    await mkdir(skillsRoot, { recursive: true })
    const hadTarget = await exists(target)
    if (hadTarget) {
      await rename(target, backup)
    }
    try {
      await rename(temp, target)
    } catch (error) {
      if (hadTarget) {
        await rename(backup, target).catch(() => undefined)
      }
      throw error
    }
    if (hadTarget) {
      await rm(backup, { recursive: true, force: true }).catch(() => undefined)
    }
    return { ok: true, status: 'installed', message: null, path: target, checksum }
  } catch (error) {
    await rm(temp, { recursive: true, force: true }).catch(() => undefined)
    return {
      ok: false,
      status: 'failed',
      message: error instanceof Error ? error.message : 'Skill 写入失败',
      path: target,
      checksum,
    }
  }
}

/**
 * 从运行时目录移除 Skill（删除/改名场景）。
 *
 * @param ownerId 用户 id
 * @param name Skill 名称
 * @sideEffect 删除 `<DSH_HOME>/skills/<name>`
 */
export async function removeSkillFromRuntime(ownerId: string, name: string): Promise<void> {
  if (assetRuntimeSurface() === 'cloud') return
  if (!SKILL_NAME_PATTERN.test(name)) return
  const home = await ensureUserDshHome(ownerId)
  await rm(join(home, 'skills', name), { recursive: true, force: true })
}

/**
 * 校验 Skill 是否已正确物化到 DSH 目录。
 *
 * @param ownerId 用户 id
 * @param row 技能行
 * @returns 校验结果与问题描述
 */
export async function verifyMaterializedSkill(
  ownerId: string,
  row: { name: string; enabled: boolean; manifest?: unknown },
): Promise<{ ok: boolean; message: string | null }> {
  if (assetRuntimeSurface() === 'cloud') return { ok: true, message: null }
  const manifest = readSkillManifest(row)
  if (manifest === null) return { ok: true, message: null }
  if (!row.enabled) return { ok: true, message: null }
  if (!SKILL_NAME_PATTERN.test(manifest.name)) {
    return { ok: false, message: 'Skill 名称不合法' }
  }
  const home = await ensureUserDshHome(ownerId)
  const file = join(home, 'skills', manifest.name, 'SKILL.md')
  try {
    const content = await readFile(file, 'utf8')
    if (content !== manifest.content) {
      return { ok: false, message: 'SKILL.md 与数据库内容不一致，请重新同步' }
    }
    return { ok: true, message: null }
  } catch {
    return { ok: false, message: 'Skill 尚未同步到本机运行时目录' }
  }
}
