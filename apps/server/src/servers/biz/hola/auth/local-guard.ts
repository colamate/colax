/**
 * @name local-guard.ts
 * @description 本地 SQLite 模式统一拒绝本地认证，注册/登录/校验一律经云端完成。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { isSqliteStorage } from '@common/database/client.js'
import { AppError } from '@common/libs/app-error.js'

/** 本地桌面运行时不提供本地注册或登录；调用即抛 503。 */
export function rejectLocalAuth(): never {
  if (!isSqliteStorage) {
    throw new Error('rejectLocalAuth must only be called in SQLite local mode')
  }
  throw new AppError(
    503,
    'CLOUD_AUTH_ONLY',
    '本地版本不提供本地注册或登录，请通过云端认证接口完成注册与登录',
  )
}
