/**
 * @name account.routes.ts
 * @description Server servers/biz/hola/auth/account.routes.ts 的HTTP 路由定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { getUserAccount } from '../../../widgets/auth/auth.service.js'
import { API_ROUTES } from '../../router.js'

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get(API_ROUTES.account.path.me, { preHandler: [app.authenticateUser] }, async (request) => {
    const claims = request.auth
    if (!claims) {
      throw new Error('authenticateUser must populate request.auth')
    }

    return getUserAccount(claims.sub)
  })
}
