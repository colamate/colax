/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 通用分页、列表参数与服务端错误包络约束。 */

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface ListParams {
  query?: string
  status?: 'active' | 'disabled'
  page?: number
  pageSize?: number
}

export interface ErrorBody {
  error?: { code?: string; message?: string }
}
