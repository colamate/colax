/**
 * @name users.ts
 * @description 注册用户域的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 注册用户域的 Request/Response 约束。 */

export interface UserItem {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  avatarUrl: string | null
  operatorId: string | null
  operatorName: string | null
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface UserDetail extends UserItem {
  sessionCount: number
  lastSessionAt: string | null
}

export interface UserPageResponse {
  users: UserItem[]
  total: number
  page: number
  pageSize: number
}
