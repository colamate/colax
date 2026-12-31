/**
 * @name assets.ts
 * @description Hub 资源目录、发布、版本与安装接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch } from '../lib/http'
import type { HubAsset, HubInstallation, ListResponse } from '../lib/types'

/** 资源目录查询参数。 */
export interface AssetQuery {
  kind?: string
  q?: string
  category?: string
  tag?: string
  surface?: string
  sort?: string
  mine?: string
  page?: number
  pageSize?: number
}

/** 创建资源草稿的请求体。 */
export interface CreateAssetBody {
  kind: string
  name: string
  displayName: string
  description: string
  category: string
  tags: string[]
  version: string
  manifest: Record<string, unknown>
  sourceUrl?: string | null
  surface: string
  changelog?: string | null
}

/** 编辑草稿或驳回态资源的请求体。 */
export type UpdateAssetBody = Partial<CreateAssetBody>

/** 提交新版本的请求体。 */
export interface CreateVersionBody {
  version: string
  manifest: Record<string, unknown>
  changelog?: string
}

/** 安装到个人资产的请求体。 */
export interface InstallAssetBody {
  secrets?: { env?: Record<string, string>; headers?: Record<string, string> }
  strategy?: 'keep_local' | 'overwrite'
}

function queryString(query: AssetQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const text = params.toString()
  return text === '' ? '' : `?${text}`
}

/**
 * 查询公开目录或我的发布；目录匿名可读，`mine=1` 需 user 登录。
 *
 * @param query 筛选、排序与分页参数
 * @returns 资产分页列表
 */
export function listAssets(query: AssetQuery = {}): Promise<ListResponse<HubAsset>> {
  return apiFetch<ListResponse<HubAsset>>(`/hub/assets${queryString(query)}`, {
    auth: query.mine === '1' ? 'user' : 'none',
  })
}

/**
 * 查询资产详情与版本历史；非公开资产仅作者或管理员可读。
 *
 * @param id 资产 ID
 * @returns 资产详情
 */
export function getAsset(id: string): Promise<HubAsset> {
  return apiFetch<HubAsset>(`/hub/assets/${encodeURIComponent(id)}`, {
    auth: 'user',
  })
}

/**
 * 以管理员 JWT 读取任意状态资产详情（审核台专用）。
 *
 * @param id 资产 ID
 * @returns 资产详情
 */
export function getAssetForManager(id: string): Promise<HubAsset> {
  return apiFetch<HubAsset>(`/hub/assets/${encodeURIComponent(id)}`, {
    auth: 'manager',
  })
}

/**
 * 创建资源草稿。
 *
 * @param body 资产字段与 manifest
 * @returns 新建资产
 */
export function createAsset(body: CreateAssetBody): Promise<{ asset: HubAsset }> {
  return apiFetch<{ asset: HubAsset }>('/hub/assets', { method: 'POST', body, auth: 'user' })
}

/**
 * 编辑草稿或驳回态资源。
 *
 * @param id 资产 ID
 * @param body 更新字段
 * @returns 更新后的资产
 */
export function updateAsset(id: string, body: UpdateAssetBody): Promise<{ asset: HubAsset }> {
  return apiFetch<{ asset: HubAsset }>(`/hub/assets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    auth: 'user',
  })
}

/**
 * 删除草稿或驳回态资源。
 *
 * @param id 资产 ID
 * @returns 无返回值
 */
export function deleteAsset(id: string): Promise<void> {
  return apiFetch<void>(`/hub/assets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: 'user',
  })
}

/**
 * 提交资产审核。
 *
 * @param id 资产 ID
 * @returns 提交后的资产
 */
export function submitAsset(id: string): Promise<{ asset: HubAsset }> {
  return apiFetch<{ asset: HubAsset }>(`/hub/assets/${encodeURIComponent(id)}/submit`, {
    method: 'POST',
    auth: 'user',
  })
}

/**
 * 发布新版本并重新进入审核队列。
 *
 * @param id 资产 ID
 * @param body 版本、manifest 与变更说明
 * @returns 更新后的资产
 */
export function createAssetVersion(
  id: string,
  body: CreateVersionBody,
): Promise<{ asset: HubAsset }> {
  return apiFetch<{ asset: HubAsset }>(`/hub/assets/${encodeURIComponent(id)}/versions`, {
    method: 'POST',
    body,
    auth: 'user',
  })
}

/**
 * 安装已发布资产到个人 `hola_*` 表。
 *
 * @param id 资产 ID
 * @param body 安装策略与可选密钥补齐
 * @returns 安装记录及是否为新建
 */
export function installAsset(
  id: string,
  body: InstallAssetBody = {},
): Promise<{ installation: HubInstallation; created: boolean }> {
  return apiFetch<{ installation: HubInstallation; created: boolean }>(
    `/hub/assets/${encodeURIComponent(id)}/install`,
    { method: 'POST', body, auth: 'user' },
  )
}
