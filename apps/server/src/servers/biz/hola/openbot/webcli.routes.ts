/**
 * @name webcli.routes.ts
 * @description WebCli_PRO 桥接接口：状态、daemon 启停、命令转发与 Chrome 扩展安装。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import {
  ensureWebcliDaemon,
  getWebcliInstallInfo,
  getWebcliStatus,
  installWebcliExtension,
  sendWebcliCommand,
  stopWebcliDaemon,
} from '@widget/webcli/webcli.service.js'

const WebcliCommandSchema = z
  .object({
    action: z.string().min(1),
    session: z.string().min(1).max(64).optional(),
    timeout: z.number().int().min(1).max(600).optional(),
  })
  .catchall(z.unknown())

/**
 * WebCli_PRO 桥接接口：状态、daemon 启停、命令转发与 Chrome 扩展安装。
 *
 * 所有接口都要求产品端登录态；命令转发只面向本机回环 daemon。
 */
export async function webcliRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.webcli.path.status, async () => ({ webcli: await getWebcliStatus() }))

  app.post(API_ROUTES.webcli.path.daemonStart, async () => ({
    webcli: await ensureWebcliDaemon(),
  }))

  app.post(API_ROUTES.webcli.path.daemonStop, async () => ({
    webcli: await stopWebcliDaemon(),
  }))

  app.post(API_ROUTES.webcli.path.command, async (request) => {
    const input = parseInput(WebcliCommandSchema, request.body)
    return { result: await sendWebcliCommand(input) }
  })

  app.get(API_ROUTES.webcli.path.installInfo, async () => ({
    webcli: getWebcliInstallInfo(),
  }))

  app.post(API_ROUTES.webcli.path.install, async () => ({
    webcli: await installWebcliExtension(),
  }))
}
