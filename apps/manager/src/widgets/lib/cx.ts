/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 类名合并：仅保留非空字符串后以空格拼接；非字符串入参（如 Base UI 的状态函数）忽略。 */
export function cx(...values: readonly unknown[]): string {
  return values
    .filter((value): value is string => typeof value === 'string' && value !== '')
    .join(' ')
}
