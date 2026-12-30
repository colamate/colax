/**
 * @name types.ts
 * @description 登录页私有类型：登录/注册/验证阶段与表单值约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 登录页私有类型：登录/注册/验证阶段与表单值约束。 */

export type AuthMode = 'login' | 'register' | 'verify'

export interface LoginValues {
  email: string
  password: string
  displayName?: string
}

/** 待验证阶段的来源，用于区分「注册后首次验证」与「未验证登录被拦截」。 */
export interface VerificationTarget {
  readonly email: string
  readonly reason: 'register' | 'login'
}

export interface VerifyValues {
  email: string
  code?: string
  token?: string
}
