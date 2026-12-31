/**
 * @name error-handling.ts
 * @description Hub 接口异常的统一中文映射与 401 登录引导。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ucenterLoginUrl } from '@common/config/session'
import { ApiError } from '../api/api'

export interface ErrorHandlingOptions {
  /** 当前页面路径，用于登录后回跳。 */
  pathname?: string
  /** 是否由用户态写操作触发；401 时跳转用户中心登录。 */
  redirectOnUnauthorized?: boolean
}

/**
 * 将捕获的异常转换为可直接展示的中文文案，并在必要时跳转登录。
 *
 * @param error 捕获的异常
 * @param options 登录引导选项
 * @returns 中文错误提示
 */
export function describeApiError(error: unknown, options: ErrorHandlingOptions = {}): string {
  if (!(error instanceof ApiError)) return '操作失败，请稍后重试'
  if (error.status === 401 && options.redirectOnUnauthorized === true) {
    const target = options.pathname ?? window.location.pathname + window.location.search
    window.location.assign(ucenterLoginUrl(target))
    return error.displayMessage
  }
  return error.displayMessage
}

/** 判断异常是否为登录态失效。 */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

/** 判断异常是否为权限不足（含需要 manager 身份）。 */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403
}
