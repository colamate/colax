/**
 * @name types.ts
 * @description Hub 前后端共享的数据契约类型，与 `/hub/*` 响应字段保持一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  AssetCategory,
  AssetKind,
  AssetStatus,
  AssetSurface,
  Module,
  Platform,
  Priority,
  RequirementStatus,
} from '@common/config/labels'

/** 统一分页列表响应。 */
export interface ListResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** 版本历史摘要。 */
export interface AssetVersion {
  id: string
  version: string
  checksum: string | null
  changelog: string | null
  publishedAt: string | null
  createdAt: string
}

/** Hub 资源条目；manifest 已由后端脱敏。 */
export interface HubAsset {
  id: string
  kind: AssetKind
  name: string
  displayName: string
  description: string
  category: AssetCategory
  tags: string[]
  version: string
  manifest: Record<string, unknown>
  sourceUrl: string | null
  checksum: string | null
  capabilities: string[]
  surface: AssetSurface
  verificationLevel?: string | null
  status: AssetStatus
  reviewNote: string | null
  installCount: number
  publishedAt: string | null
  authorId: string
  createdAt: string
  updatedAt: string
  versions?: AssetVersion[]
}

/** 用户个人安装记录。 */
export interface HubInstallation {
  id: string
  assetId: string
  assetName: string | null
  displayName: string | null
  kind: AssetKind | string
  targetKind: string
  targetId: string
  installedVersion: string
  latestVersion: string | null
  updateAvailable: boolean
  syncedAt: string | null
  createdAt: string
  updatedAt: string
}

/** 需求评论。 */
export interface RequirementComment {
  id: string
  requirementId: string
  authorId: string
  authorRole: 'user' | 'manager'
  body: string
  createdAt: string
}

/** 需求条目。 */
export interface HubRequirement {
  id: string
  platform: Platform
  module: Module
  title: string
  description: string
  status: RequirementStatus
  priority: Priority
  prdRef: string | null
  submitterId: string
  assigneeId: string | null
  voteCount: number
  closedAt: string | null
  createdAt: string
  updatedAt: string
  comments?: RequirementComment[]
}

/** 当前登录用户精简资料。 */
export interface HubUser {
  id: string
  email: string
  displayName?: string | null
}

/** 管理员登录态，与用户 Cookie 隔离。 */
export interface ManagerSession {
  accessToken: string
  email?: string
  id?: string
}
