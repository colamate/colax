/**
 * @name common.ts
 * @description 通用分页、列表参数与服务端错误包络约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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
  operatorId?: string
  page?: number
  pageSize?: number
}

export interface ErrorBody {
  error?: { code?: string; message?: string }
}
