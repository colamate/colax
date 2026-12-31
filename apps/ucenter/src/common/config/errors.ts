/**
 * @name errors.ts
 * @description 后端稳定错误码到中文提示的映射，保证各入口文案一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 常见认证与个人中心错误码的中文提示。 */
export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  INVALID_CREDENTIALS: '邮箱或密码不正确，请重试',
  EMAIL_NOT_VERIFIED: '邮箱尚未验证，请先完成邮箱验证再登录',
  EMAIL_TAKEN: '该邮箱已被注册，请直接登录或更换邮箱',
  INVALID_VERIFICATION_CODE: '验证码不正确或已失效，请重新输入',
  VERIFICATION_EXPIRED: '验证链接已过期，请重新发送验证邮件',
  VERIFICATION_RATE_LIMITED: '操作过于频繁，请稍后再试',
  VERIFICATION_INVALID: '验证请求无效，请重新发起',
  RATE_LIMITED: '操作过于频繁，请稍后再试',
  MAIL_NOT_CONFIGURED: '邮件发送渠道尚未配置，请联系管理员',
  OAUTH_PROVIDER_DISABLED: '该第三方登录方式暂未开放',
  OAUTH_STATE_INVALID: '第三方授权状态失效，请重新发起登录',
  OAUTH_EMAIL_UNVERIFIED: '第三方账号邮箱未验证，无法完成绑定',
  OAUTH_ALREADY_BOUND: '该第三方账号已绑定其他用户，请先解绑后再试',
  OAUTH_TICKET_INVALID: '登录票据已失效，请重新登录',
  LAST_LOGIN_METHOD: '至少需保留一种登录方式，请先绑定邮箱密码或其他第三方账号',
  UNAUTHORIZED: '登录已过期，请重新登录',
  ACCOUNT_MISSING: '账号不存在或已被移除',
  INVALID_PROFILE: '资料内容不符合要求，请检查后重试',
  NETWORK_ERROR: '网络异常，请检查连接后重试',
}

/**
 * 根据错误码查找中文提示。
 *
 * @param code 后端返回的错误码，可能是 undefined
 * @param fallback 未命中映射时的兜底文案
 * @returns 可直接展示给用户的中文提示
 */
export function errorMessage(code: string | undefined, fallback = '操作失败，请稍后重试'): string {
  return code === undefined ? fallback : (ERROR_MESSAGES[code] ?? fallback)
}
