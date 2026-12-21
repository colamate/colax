/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { API_ROUTES } from '../../router.js'
import { getHarnessStatus } from '../../../widgets/harness/harness.service.js'

/**
 * Harness 聚合只读接口：本地资产计数 + 登录门探针 + 能力面声明。
 *
 * 产品表是元数据的事实源，Host live 数据 best-effort；探针失败返回
 * `degraded: true` 而不是 500，前端据此降级展示。
 */
export async function harnessRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.harness.path.status, async () => ({ harness: await getHarnessStatus() }))
}
