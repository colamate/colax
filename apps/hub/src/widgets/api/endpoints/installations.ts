/**
 * @name installations.ts
 * @description Hub 个人安装列表、版本更新与卸载接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch } from '../lib/http'
import type { HubInstallation } from '../lib/types'
import type { InstallAssetBody } from './assets'

/** 查询当前用户的安装记录与可更新版本提示。 */
export function listInstallations(): Promise<{ items: HubInstallation[] }> {
  return apiFetch<{ items: HubInstallation[] }>('/hub/installations', { auth: 'user' })
}

/**
 * 更新已安装资产到最新已发布版本。
 *
 * @param id 安装记录 ID
 * @param body 本地配置保留策略与可选密钥
 * @returns 更新后的安装记录与是否实际更新
 */
export function updateInstallation(
  id: string,
  body: InstallAssetBody = { strategy: 'keep_local' },
): Promise<{ installation: HubInstallation; updated: boolean }> {
  return apiFetch<{ installation: HubInstallation; updated: boolean }>(
    `/hub/installations/${encodeURIComponent(id)}`,
    { method: 'POST', body, auth: 'user' },
  )
}

/**
 * 卸载个人安装，仅删除个人资产关联与本地物化内容。
 *
 * @param id 安装记录 ID
 * @returns 无返回值
 */
export function uninstallInstallation(id: string): Promise<void> {
  return apiFetch<void>(`/hub/installations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: 'user',
  })
}
