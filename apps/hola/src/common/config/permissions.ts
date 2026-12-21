/**
 * @name permissions.ts
 * @description 会话权限预设 id；写入偏好与 hola_sessions.permission_preset。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 会话权限预设 id；写入偏好与 hola_sessions.permission_preset。 */
import type { PermissionPresetId as ContractPermissionPresetId } from '@colax/contracts'

export type PermissionPresetId = ContractPermissionPresetId

/** 权限预设定义。 */
export interface PermissionPresetDefinition {
  readonly id: PermissionPresetId
  readonly label: string
  readonly description: string
  /** 高风险预设需要显式确认后才能启用。 */
  readonly risk: boolean
}

export const PERMISSION_PRESETS: readonly PermissionPresetDefinition[] = [
  {
    id: 'read-only',
    label: '只读',
    description: '只允许读取工作区与查询信息，不修改文件',
    risk: false,
  },
  {
    id: 'workspace-write',
    label: '工作区可写',
    description: '允许修改当前工作区内的文件',
    risk: false,
  },
  {
    id: 'full-access',
    label: '完全访问',
    description: '允许执行命令并访问工作区外的资源',
    risk: true,
  },
]

export const DEFAULT_PERMISSION_PRESET: PermissionPresetId = 'workspace-write'

/** 判断任意值是否为合法权限预设 id。 */
export function isPermissionPresetId(value: unknown): value is PermissionPresetId {
  return value === 'read-only' || value === 'workspace-write' || value === 'full-access'
}

/** 取权限预设的展示名称；未知值原样返回。 */
export function permissionPresetLabel(value: PermissionPresetId): string {
  return PERMISSION_PRESETS.find((preset) => preset.id === value)?.label ?? value
}
