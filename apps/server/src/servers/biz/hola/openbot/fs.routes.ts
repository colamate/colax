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
import { createDirectory, listDirectories } from '@widget/openbot/fs/fs.service.js'
import { ownerIdOf } from '@widget/openbot/shared.js'
import {
  createCloudDirectory,
  isCloudWorkspace,
  listCloudDirectories,
} from '@widget/workspace/cloud-workspace.service.js'

const DirectoryQuerySchema = z.object({
  path: z.string().trim().max(2048).optional(),
})

const CreateDirectorySchema = z.object({
  parentPath: z.string().trim().max(2048).optional(),
  name: z.string().trim().min(1).max(128),
})

/** 本机目录选择器路由。 */
export async function fsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.fs.path.directories, async (request) => {
    const query = parseInput(DirectoryQuerySchema, request.query)
    if (isCloudWorkspace()) {
      return listCloudDirectories(ownerIdOf(request), query.path)
    }
    return listDirectories(query.path)
  })

  app.post(API_ROUTES.fs.path.directories, async (request, reply) => {
    const input = parseInput(CreateDirectorySchema, request.body)
    const directory = isCloudWorkspace()
      ? await createCloudDirectory(ownerIdOf(request), {
          parentPath: input.parentPath,
          name: input.name,
        })
      : await createDirectory(input.parentPath, input.name)
    return reply.code(201).send({ directory })
  })
}
