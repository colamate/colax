/**
 * @name chat-errors.ts
 * @description 归一化后的聊天错误：稳定错误码 + 用户可读中文。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 归一化后的聊天错误：稳定错误码 + 用户可读中文。 */
export interface ChatErrorCopy {
  readonly code: string
  readonly message: string
}

const INTERNAL_PATTERN =
  /DEEPSEEK_API_KEY|OPENBOT_CHAT_|llm-deepseek|deepseek-official|provider route|ECONNRESET/i

/**
 * 把 DSH / 提供方的底层错误翻译成中文可行动文案。
 * 原始详情只留在日志，不下发给浏览器。
 *
 * @param raw 底层错误文本
 * @returns 稳定错误码与中文文案
 */
export function friendlyChatError(raw: string): ChatErrorCopy {
  const message = raw.trim()
  if (/[\u4e00-\u9fa5]/.test(message) && !INTERNAL_PATTERN.test(message)) {
    return { code: 'CHAT_FAILED', message }
  }
  if (/no api key|api key.*missing|missing.*api key/i.test(message)) {
    return {
      code: 'CHAT_MODEL_UNCONFIGURED',
      message: '尚未配置可用的模型，请先在设置中配置供应商与密钥',
    }
  }
  if (/provider route|profile.*not found|model.*not found|no such model/i.test(message)) {
    return {
      code: 'CHAT_MODEL_UNROUTABLE',
      message: '模型路由不可用，请检查供应商与模型配置',
    }
  }
  if (/401|unauthori[sz]ed|invalid.*key|authentication failed/i.test(message)) {
    return {
      code: 'CHAT_AUTH_FAILED',
      message: '模型密钥无效或已过期，请到设置中更新供应商密钥',
    }
  }
  if (/403|forbidden|permission denied/i.test(message)) {
    return {
      code: 'CHAT_PERMISSION_DENIED',
      message: '当前账号无权使用该模型，请检查密钥或权限配置',
    }
  }
  if (/429|rate limit|too many requests/i.test(message)) {
    return { code: 'CHAT_RATE_LIMITED', message: '请求过于频繁，请稍后再试' }
  }
  if (/econnreset|econnrefused|network|fetch failed|timeout|timed out/i.test(message)) {
    return { code: 'CHAT_NETWORK', message: '网络连接异常，请检查网络后重试' }
  }
  return { code: 'CHAT_FAILED', message: '模型暂时不可用，请稍后重试' }
}
