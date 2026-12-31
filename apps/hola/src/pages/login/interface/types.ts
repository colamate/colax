/**
 * @name types.ts
 * @description 登录页私有类型：登录/注册阶段与表单值约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type AuthMode = 'login' | 'register'

export interface LoginValues {
  email: string
  password: string
  displayName?: string
  /** 注册时随用户名、邮箱、密码一并提交的 6 位邮箱验证码。 */
  code?: string
}
