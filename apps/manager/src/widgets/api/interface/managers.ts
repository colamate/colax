/**
 * @name managers.ts
 * @description 管理员账号域的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 管理员账号域的 Request/Response 约束。 */

export interface ManagerItem {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface ManagerDraft {
  email: string
  password: string
  displayName: string
  roleCodes: string[]
}

export interface ManagerPageResponse {
  managers: ManagerItem[]
  total: number
  page: number
  pageSize: number
}
