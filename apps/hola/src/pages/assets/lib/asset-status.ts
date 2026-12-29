/**
 * @name asset-status.ts
 * @description 资产状态文案与徽标色调映射，供卡片、轮询与测试复用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { McpStatus, SkillStatus } from '@widget/api/interface/assets'

/** Badge 组件可用的视觉变体子集。 */
export type AssetBadgeTone = 'outline' | 'secondary' | 'success' | 'destructive'

const SKILL_STATUS: Record<SkillStatus, { label: string; tone: AssetBadgeTone }> = {
  installing: { label: '安装中', tone: 'secondary' },
  verifying: { label: '校验中', tone: 'secondary' },
  installed: { label: '已安装', tone: 'success' },
  failed: { label: '安装失败', tone: 'destructive' },
  disabled: { label: '已停用', tone: 'outline' },
  update_available: { label: '有更新', tone: 'secondary' },
}

const MCP_STATUS: Record<McpStatus, { label: string; tone: AssetBadgeTone }> = {
  installing: { label: '安装中', tone: 'secondary' },
  probing: { label: '探测中', tone: 'secondary' },
  connected: { label: '已连接', tone: 'success' },
  needs_auth: { label: '需鉴权', tone: 'destructive' },
  waiting_credentials: { label: '缺少密钥', tone: 'destructive' },
  reconnecting: { label: '重连中', tone: 'secondary' },
  failed: { label: '连接失败', tone: 'destructive' },
  disabled: { label: '已停用', tone: 'outline' },
  cleanup_failed: { label: '清理失败', tone: 'destructive' },
}

/** 返回 Skill 状态展示信息。 */
export function skillStatusInfo(status: SkillStatus): { label: string; tone: AssetBadgeTone } {
  return SKILL_STATUS[status] ?? { label: status, tone: 'outline' }
}

/** 返回 MCP 状态展示信息。 */
export function mcpStatusInfo(status: McpStatus): { label: string; tone: AssetBadgeTone } {
  return MCP_STATUS[status] ?? { label: status, tone: 'outline' }
}

/** 资产状态是否处于过渡态，用于驱动列表轮询。 */
export function isTransitionalStatus(status: string): boolean {
  return (
    status === 'installing' ||
    status === 'verifying' ||
    status === 'probing' ||
    status === 'reconnecting'
  )
}

/** 判断 MCP 是否可重试（失败或需鉴权等）。 */
export function canRetryMcpStatus(status: McpStatus): boolean {
  return (
    status === 'failed' ||
    status === 'needs_auth' ||
    status === 'waiting_credentials' ||
    status === 'cleanup_failed'
  )
}
