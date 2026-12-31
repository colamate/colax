/**
 * @name requirements.ts
 * @description Hub 需求池、投票、评论与管理分诊接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch } from '../lib/http'
import type { HubRequirement, ListResponse, RequirementComment } from '../lib/types'

/** 需求查询参数。 */
export interface RequirementQuery {
  platform?: string
  status?: string
  priority?: string
  module?: string
  q?: string
  page?: number
  pageSize?: number
}

/** 提交需求的请求体。 */
export interface CreateRequirementBody {
  platform: string
  module: string
  title: string
  description: string
  priority: string
}

/** 管理员修改需求状态的请求体。 */
export interface AdminRequirementBody {
  status?: string
  priority?: string
  module?: string
  assigneeId?: string | null
  prdRef?: string | null
  reason?: string
}

function queryString(query: RequirementQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const text = params.toString()
  return text === '' ? '' : `?${text}`
}

/**
 * 查询需求列表/看板；匿名可读。
 *
 * @param query 筛选与分页参数
 * @returns 需求分页列表
 */
export function listRequirements(
  query: RequirementQuery = {},
): Promise<ListResponse<HubRequirement>> {
  return apiFetch<ListResponse<HubRequirement>>(`/hub/requirements${queryString(query)}`, {
    auth: 'none',
  })
}

/**
 * 查询需求详情与时间倒序评论。
 *
 * @param id 需求 ID
 * @returns 需求详情
 */
export function getRequirement(id: string): Promise<HubRequirement> {
  return apiFetch<HubRequirement>(`/hub/requirements/${encodeURIComponent(id)}`, { auth: 'none' })
}

/**
 * 提交新需求。
 *
 * @param body 平台、模块、标题、描述与优先级
 * @returns 新建需求
 */
export function createRequirement(
  body: CreateRequirementBody,
): Promise<{ requirement: HubRequirement }> {
  return apiFetch<{ requirement: HubRequirement }>('/hub/requirements', {
    method: 'POST',
    body,
    auth: 'user',
  })
}

/**
 * 删除本人未进入开发态的需求。
 *
 * @param id 需求 ID
 * @returns 无返回值
 */
export function deleteRequirement(id: string): Promise<void> {
  return apiFetch<void>(`/hub/requirements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: 'user',
  })
}

/**
 * 切换当前用户对需求的投票（再次点击取消）。
 *
 * @param id 需求 ID
 * @returns 最新投票状态与票数
 */
export function toggleVote(id: string): Promise<{ voted: boolean; voteCount: number }> {
  return apiFetch<{ voted: boolean; voteCount: number }>(
    `/hub/requirements/${encodeURIComponent(id)}/vote`,
    { method: 'POST', auth: 'user' },
  )
}

/** 查询需求评论。 */
export function listComments(id: string): Promise<{ items: RequirementComment[] }> {
  return apiFetch<{ items: RequirementComment[] }>(
    `/hub/requirements/${encodeURIComponent(id)}/comments`,
    { auth: 'none' },
  )
}

/**
 * 发表需求评论。
 *
 * @param id 需求 ID
 * @param body 评论正文
 * @returns 新建评论
 */
export function createComment(
  id: string,
  body: { body: string },
): Promise<{ comment: RequirementComment }> {
  return apiFetch<{ comment: RequirementComment }>(
    `/hub/requirements/${encodeURIComponent(id)}/comments`,
    { method: 'POST', body, auth: 'user' },
  )
}

/**
 * 管理员分诊：修改状态、优先级、模块、负责人或关联 PRD。
 *
 * @param id 需求 ID
 * @param body 管理字段
 * @returns 更新后的需求
 */
export function updateRequirementAdmin(
  id: string,
  body: AdminRequirementBody,
): Promise<{ requirement: HubRequirement }> {
  return apiFetch<{ requirement: HubRequirement }>(
    `/hub/admin/requirements/${encodeURIComponent(id)}`,
    { method: 'PATCH', body, auth: 'manager' },
  )
}

/**
 * 管理员删除需求。
 *
 * @param id 需求 ID
 * @returns 无返回值
 */
export function deleteRequirementAdmin(id: string): Promise<void> {
  return apiFetch<void>(`/hub/admin/requirements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: 'manager',
  })
}
