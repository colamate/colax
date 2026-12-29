/**
 * @name asset.runtime.ts
 * @description Skills / MCP 资产的运行端能力声明：桌面本地 DSH 与云端 Worker 的能力矩阵。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { env } from '@common/libs/env.js'

/** 当前进程所属的运行端类型：Node 本地 Server 或 Cloudflare Worker。 */
export type AssetRuntimeSurface = 'local' | 'cloud'

/** 导入方式；首版只开放手工粘贴与 URL。 */
export type AssetImportMode = 'inline' | 'url'

/** 当前运行端的资产能力矩阵，前端据此禁用不支持的选项。 */
export interface AssetCapabilities {
  readonly surface: AssetRuntimeSurface
  readonly transports: readonly ('stdio' | 'streamable-http')[]
  readonly importModes: readonly AssetImportMode[]
  readonly supportsSkillFiles: boolean
  readonly supportsSkillScripts: boolean
  readonly supportsOAuth: boolean
  readonly maxSkillBytes: number
  readonly maxSkillFiles: number
  readonly maxImportBytes: number
}

export const MAX_SKILL_BYTES = 1024 * 1024
export const MAX_SKILL_FILES = 50
export const MAX_IMPORT_BYTES = 1024 * 1024

/**
 * 判定当前运行端。
 * Worker 使用 D1 存储（STORAGE_DRIVER=d1）；本地 Server 使用 MySQL/SQLite 并具备本机 DSH。
 *
 * @returns `cloud` 或 `local`
 */
export function assetRuntimeSurface(): AssetRuntimeSurface {
  return env.STORAGE_DRIVER === 'd1' ? 'cloud' : 'local'
}

/**
 * 返回当前运行端支持的资产能力矩阵。
 *
 * @param surface 可选覆盖运行端，默认取当前进程
 * @returns 只读能力对象，可直接序列化为 API 响应
 */
export function assetCapabilities(
  surface: AssetRuntimeSurface = assetRuntimeSurface(),
): AssetCapabilities {
  const local = surface === 'local'
  return {
    surface,
    transports: local ? ['stdio', 'streamable-http'] : ['streamable-http'],
    importModes: ['inline', 'url'],
    supportsSkillFiles: local,
    supportsSkillScripts: local,
    supportsOAuth: false,
    maxSkillBytes: MAX_SKILL_BYTES,
    maxSkillFiles: MAX_SKILL_FILES,
    maxImportBytes: MAX_IMPORT_BYTES,
  }
}

/**
 * 计算某条 Skill 在当前运行端实际可用的能力列表。
 *
 * @param surface 运行端
 * @param files Skill 附属文件列表
 * @returns 能力标识数组（instructions / files / scripts）
 */
export function skillRuntimeCapabilities(
  surface: AssetRuntimeSurface,
  files: readonly { path: string }[],
): string[] {
  const capabilities = ['instructions']
  if (surface !== 'local') return capabilities
  if (files.length > 0) capabilities.push('files')
  if (files.some((file) => file.path.startsWith('scripts/'))) capabilities.push('scripts')
  return capabilities
}

/**
 * 计算某条 MCP 在当前运行端的能力列表。
 *
 * @param surface 运行端
 * @param transport MCP transport（已归一化）
 * @returns 可用 transport 列表
 */
export function mcpRuntimeCapabilities(
  surface: AssetRuntimeSurface,
  transport: 'stdio' | 'streamable-http',
): string[] {
  if (surface === 'local') return ['stdio', 'streamable-http']
  return transport === 'streamable-http' ? ['streamable-http'] : []
}
