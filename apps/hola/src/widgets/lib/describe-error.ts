/**
 * @name describe-error.ts
 * @description 用户可见文案里绝不能出现的内部实现词。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ApiError } from '@widget/api/lib/http'

/** 用户可见文案里绝不能出现的内部实现词。 */
const INTERNAL_TOKENS = [
  'DEEPSEEK_API_KEY',
  'OPENBOT_CHAT_',
  'llm-deepseek',
  'deepseek-official',
  'provider route',
  'ECONNRESET',
  'Invalid or expired access token',
]

/** 服务端 SSE error 帧或结构化错误。 */
interface StructuredError {
  readonly type?: string
  readonly code?: string
  readonly message?: string
}

function hasInternalToken(text: string): boolean {
  return INTERNAL_TOKENS.some((token) => text.includes(token))
}

function isChinese(text: string): boolean {
  return /[\u4e00-\u9fa5]/.test(text)
}

/** 从 Error / 字符串 / SSE 帧对象中取出可判断的字段。 */
function inspect(error: unknown): { code: string; status: number; message: string } {
  if (error instanceof ApiError) {
    return { code: error.code, status: error.status, message: error.message }
  }
  if (error instanceof Error) {
    return { code: '', status: 0, message: error.message }
  }
  if (typeof error === 'string') {
    return { code: '', status: 0, message: error }
  }
  if (typeof error === 'object' && error !== null) {
    const value = error as StructuredError
    return {
      code: typeof value.code === 'string' ? value.code : '',
      status: 0,
      message: typeof value.message === 'string' ? value.message : '',
    }
  }
  return { code: '', status: 0, message: '' }
}

/**
 * 把任意错误归一化为中文可行动文案。
 *
 * 已是中文且不含内部词的业务错误原样返回；底层英文/协议错误只给用户
 * 配置或重试指引，原始详情留在服务端日志。
 *
 * @param error 捕获到的错误、SSE error 帧或字符串
 * @returns 用户可读的中文文案
 */
export function describe(error: unknown): string {
  const { code, status, message } = inspect(error)

  if (isChinese(message) && !hasInternalToken(message)) {
    return message
  }

  if (status === 401 || /invalid or expired|unauthori[sz]ed|token.*expired/i.test(message)) {
    return '登录已过期，请重新登录'
  }
  if (status === 403 || /forbidden|permission denied/i.test(message)) {
    return '当前账号无权使用该模型，请检查密钥或权限配置'
  }
  if (code === 'CHAT_MODEL_UNCONFIGURED' || /no api key|api key.*missing|未配置.*模型/i.test(message)) {
    return '尚未配置可用的模型，请先到设置中配置供应商与密钥'
  }
  if (
    code === 'CHAT_MODEL_UNROUTABLE' ||
    /provider route|profile.*not found|model.*not found|no such model/i.test(message)
  ) {
    return '模型路由不可用，请检查供应商与模型配置'
  }
  if (code === 'CHAT_AUTH_FAILED' || /401|invalid.*key|authentication failed/i.test(message)) {
    return '模型密钥无效或已过期，请到设置中更新供应商密钥'
  }
  if (
    code === 'CHAT_RATE_LIMITED' ||
    /rate limit|too many requests|\b429\b/i.test(message)
  ) {
    return '请求过于频繁，请稍后再试'
  }
  if (
    status === 0 ||
    code === 'NETWORK_ERROR' ||
    code === 'CHAT_NETWORK' ||
    /network|fetch failed|econnreset|econnrefused|timeout|timed out/i.test(message)
  ) {
    return '网络连接异常，请检查网络后重试'
  }
  return '操作失败，请稍后重试'
}
