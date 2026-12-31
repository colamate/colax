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

/** 服务端稳定错误码到用户文案的优先映射；必须先于状态码兜底，避免 401/403 误伤业务错误。 */
const CODE_MESSAGES: Record<string, string> = {
  EMAIL_TAKEN: '该邮箱已注册，请直接登录或更换邮箱',
  EMAIL_NOT_VERIFIED: '邮箱尚未验证，请先完成邮箱验证后再登录',
  INVALID_VERIFICATION_CODE: '验证码错误，请检查后重新输入',
  VERIFICATION_EXPIRED: '验证码已过期或尝试次数过多，请重新发送',
  VERIFICATION_RATE_LIMITED: '发送过于频繁，请稍后再试',
  MAIL_NOT_CONFIGURED: '邮箱验证邮件渠道尚未配置，请联系管理员',
  MAIL_DELIVERY_FAILED: '验证邮件发送失败，请稍后重试',
  OAUTH_PROVIDER_DISABLED: '该第三方登录暂未开放',
  OAUTH_STATE_INVALID: '第三方登录状态已失效，请重新发起',
  OAUTH_EXCHANGE_FAILED: '第三方账号授权失败，请重试',
  OAUTH_EMAIL_UNVERIFIED: '第三方账号邮箱未验证，请先在第三方平台完成验证',
  OAUTH_ALREADY_BOUND: '该第三方账号已绑定其他账号',
  INVALID_CREDENTIALS: '邮箱或密码不正确',
  ACCOUNT_DISABLED: '该账号已被禁用，请联系管理员',
  ACCOUNT_MISSING: '账号不存在或已被删除，请重新注册',
  INVALID_REFRESH_TOKEN: '登录状态已失效，请重新登录',
  VALIDATION_ERROR: '输入内容不符合要求，请检查后重试',
  RATE_LIMITED: '操作过于频繁，请稍后再试',
  CLOUD_AUTH_ONLY: '本地模式仅支持云端账号登录，请检查服务器设置或前往云端登录',
  HTTP_ERROR: '服务暂时不可用，请稍后重试',
  WORKSPACE_CLOUD_UNSUPPORTED: '云端会话暂不支持浏览工作区文件或执行终端命令，请使用桌面端或本地模式',
  WORKSPACE_PATH_OUTSIDE_PERSONAL: '只能选择个人目录内的文件夹',
  WORKSPACE_DIRECTORY_NOT_FOUND: '目录不存在，请重新选择或新建目录',
  WORKSPACE_NAME_INVALID: '目录名称不合法，请使用不含斜杠的普通名称',
  WORKSPACE_PATH_TAKEN: '该目录已存在，请更换名称',
  FS_PATH_NOT_ABSOLUTE: '目录必须为绝对路径',
  FS_DIRECTORY_NOT_FOUND: '目录不存在，请重新选择',
  PROJECT_PATH_TAKEN: '该目录已是工作区，请直接选择已有工作区',
  PROJECT_NOT_FOUND: '工作区不存在或已被删除',
  SESSION_NOT_FOUND: '会话不存在或已被删除',
  CHAT_MODEL_UNCONFIGURED: '尚未配置可用的模型，请先到设置中配置供应商与密钥',
  CHAT_MODEL_UNROUTABLE: '模型路由不可用，请检查供应商与模型配置',
  CHAT_AUTH_FAILED: '模型密钥无效或已过期，请到设置中更新供应商密钥',
  CHAT_RATE_LIMITED: '请求过于频繁，请稍后再试',
}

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
 * 优先按服务端错误码映射业务提示，再处理 HTTP 状态与底层英文错误；
 * 已是中文且不含内部词的业务错误原样返回，原始详情留在服务端日志。
 *
 * @param error 捕获到的错误、SSE error 帧或字符串
 * @returns 用户可读的中文文案
 */
export function describe(error: unknown): string {
  const { code, status, message } = inspect(error)

  if (code !== '' && CODE_MESSAGES[code] !== undefined) {
    return CODE_MESSAGES[code]
  }

  if (status >= 500) {
    return CODE_MESSAGES.HTTP_ERROR ?? '服务暂时不可用，请稍后重试'
  }

  if (isChinese(message) && !hasInternalToken(message)) {
    return message
  }

  if (status === 401 || /invalid or expired|unauthori[sz]ed|token.*expired/i.test(message)) {
    return '登录已过期，请重新登录'
  }
  if (status === 403 || /forbidden|permission denied/i.test(message)) {
    return '当前账号无权执行该操作，请检查账号角色或权限配置'
  }
  if (/no api key|api key.*missing|未配置.*模型/i.test(message)) {
    return CODE_MESSAGES.CHAT_MODEL_UNCONFIGURED ?? '尚未配置可用的模型，请先到设置中配置供应商与密钥'
  }
  if (/provider route|profile.*not found|model.*not found|no such model/i.test(message)) {
    return CODE_MESSAGES.CHAT_MODEL_UNROUTABLE ?? '模型路由不可用，请检查供应商与模型配置'
  }
  if (/401|invalid.*key|authentication failed/i.test(message)) {
    return CODE_MESSAGES.CHAT_AUTH_FAILED ?? '模型密钥无效或已过期，请到设置中更新供应商密钥'
  }
  if (/rate limit|too many requests|\b429\b/i.test(message)) {
    return CODE_MESSAGES.CHAT_RATE_LIMITED ?? '请求过于频繁，请稍后再试'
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
