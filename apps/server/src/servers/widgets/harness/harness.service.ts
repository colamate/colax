/**
 * @name harness.service.ts
 * @description 聚合 Harness 状态：本地资产计数一定成功，Host 探针失败只降级。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { count } from 'drizzle-orm'
import type { MySqlTable } from 'drizzle-orm/mysql-core'

import { db } from '@common/database/client.js'
import {
  agents,
  mcpServers,
  openbotProjects,
  openbotResources,
  openbotTasks,
  skills,
} from '@common/database/schema.js'
import { env } from '@common/libs/env.js'
import { listHarnessCapabilities } from '@widget/harness/harness.capabilities.js'
import { probeHostHealth, type HealthProbe } from '@widget/harness/harness.remote.js'

export interface HarnessAssetCounts {
  skills: number
  mcpServers: number
  agents: number
  projects: number
  tasks: number
  resources: number
}

export interface HarnessStatus {
  launcher: string
  portalUrl: string
  portal: HealthProbe
  assets: HarnessAssetCounts
  capabilities: ReturnType<typeof listHarnessCapabilities>
  degraded: boolean
}

async function tableCount(table: MySqlTable): Promise<number> {
  const [row] = await db.select({ value: count() }).from(table)
  return Number(row?.value ?? 0)
}

/**
 * 聚合 Harness 状态：本地资产计数一定成功，Host 探针失败只降级。
 *
 * 不主动拉起每用户 Host（贵），只探共享登录门；per-user 运行时状态
 * 由浏览器经 `/hosts/ensure` 按需拉起，BFF 不代答远端 workspace/skills。
 *
 * @returns 状态体；degraded 为 true 时前端应显示“live 数据不可用”
 */
export async function getHarnessStatus(): Promise<HarnessStatus> {
  const [skillsCount, mcpCount, agentCount, projectCount, taskCount, resourceCount] =
    await Promise.all([
      tableCount(skills),
      tableCount(mcpServers),
      tableCount(agents),
      tableCount(openbotProjects),
      tableCount(openbotTasks),
      tableCount(openbotResources),
    ])
  const portal =
    env.DSH_LAUNCHER === 'disabled'
      ? { online: false, degraded: true, reason: 'HOST_LAUNCHER_DISABLED' }
      : await probeHostHealth(env.DSH_PORTAL_URL).catch((caught: unknown) => ({
          online: false,
          degraded: true,
          reason: caught instanceof Error ? caught.message : 'Host unreachable',
        }))
  const degraded = portal.degraded
  return {
    launcher: env.DSH_LAUNCHER,
    portalUrl: env.DSH_PORTAL_URL,
    portal,
    assets: {
      skills: skillsCount,
      mcpServers: mcpCount,
      agents: agentCount,
      projects: projectCount,
      tasks: taskCount,
      resources: resourceCount,
    },
    capabilities: listHarnessCapabilities(),
    degraded,
  }
}
