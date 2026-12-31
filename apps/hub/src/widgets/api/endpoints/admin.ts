/**
 * @name admin.ts
 * @description Hub 管理员登录、审核台与下架接口，强制独立 manager JWT。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch } from '../lib/http'
import type { HubAsset, HubUser, ManagerSession } from '../lib/types'

/** 审核决定请求体。 */
export interface ReviewAssetBody {
  decision: 'approve' | 'reject'
  comment?: string
  verificationLevel?: 'official' | 'verified' | 'experimental'
}

/** 管理员登录响应。 */
export interface ManagerLoginResult {
  manager: HubUser
  tokens: { accessToken: string; refreshToken?: string }
}

/**
 * 使用 Manager 管理员账号登录，获取仅用于 `/hub/admin/*` 的 JWT。
 *
 * @param email 管理员邮箱
 * @param password 密码
 * @returns 管理员资料与令牌
 */
export function loginManager(email: string, password: string): Promise<ManagerLoginResult> {
  return apiFetch<ManagerLoginResult>('/manager/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: 'none',
  })
}

/**
 * 查询审核队列或审核历史；需要 manager JWT。
 *
 * @param status 审核状态，默认待审
 * @returns 资产列表
 */
export function listReviews(status = 'pending_review'): Promise<{ items: HubAsset[] }> {
  return apiFetch<{ items: HubAsset[] }>(
    `/hub/admin/reviews?status=${encodeURIComponent(status)}`,
    { auth: 'manager' },
  )
}

/**
 * 审核通过或驳回资产版本。
 *
 * @param assetId 资产 ID
 * @param body 审核决定与意见
 * @returns 审核后的资产
 */
export function reviewAsset(assetId: string, body: ReviewAssetBody): Promise<{ asset: HubAsset }> {
  return apiFetch<{ asset: HubAsset }>(`/hub/admin/reviews/${encodeURIComponent(assetId)}`, {
    method: 'POST',
    body,
    auth: 'manager',
  })
}

/**
 * 下架已发布资产。
 *
 * @param id 资产 ID
 * @param reason 1-1000 字下架原因
 * @returns 下架后的资产
 */
export function deprecateAsset(id: string, reason: string): Promise<{ asset: HubAsset }> {
  return apiFetch<{ asset: HubAsset }>(`/hub/admin/assets/${encodeURIComponent(id)}/deprecate`, {
    method: 'POST',
    body: { reason },
    auth: 'manager',
  })
}

/** 将登录响应提取为管理员会话。 */
export function toManagerSession(result: ManagerLoginResult): ManagerSession {
  return {
    accessToken: result.tokens.accessToken,
    email: result.manager?.email,
    id: result.manager?.id,
  }
}
