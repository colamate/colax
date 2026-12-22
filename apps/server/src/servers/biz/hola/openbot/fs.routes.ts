/**
 * @name fs.routes.ts
 * @description 本机目录选择器路由：登录后按需列举可读目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { API_ROUTES } from '@biz/router.js'
import { parseInput } from '@common/libs/validation.js'
import { listDirectories } from '@widget/openbot/fs/fs.service.js'

const DirectoryQuerySchema = z.object({
  path: z.string().trim().max(2048).optional(),
})

/** 本机目录选择器路由。 */
export async function fsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.fs.path.directories, async (request) => {
    const query = parseInput(DirectoryQuerySchema, request.query)
    return listDirectories(query.path)
  })
}
