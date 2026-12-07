/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 登录页私有类型：登录/注册模式与表单值约束。 */

export type AuthMode = 'login' | 'register'

export interface LoginValues {
  email: string
  password: string
  displayName?: string
}
