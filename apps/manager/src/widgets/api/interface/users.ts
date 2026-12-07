/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 注册用户域的 Request/Response 约束。 */

export interface UserItem {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  avatarUrl: string | null
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface UserPageResponse {
  users: UserItem[]
  total: number
  page: number
  pageSize: number
}
