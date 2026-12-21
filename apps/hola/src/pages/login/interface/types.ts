/**
 * @name types.ts
 * @description 登录页私有类型：登录/注册模式与表单值约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 登录页私有类型：登录/注册模式与表单值约束。 */

export type AuthMode = 'login' | 'register'

export interface LoginValues {
  email: string
  password: string
  displayName?: string
}
