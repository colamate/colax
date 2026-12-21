/**
 * @name cx.ts
 * @description 类名合并：仅保留非空字符串后以空格拼接；非字符串入参（如 Base UI 的状态函数）忽略。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 类名合并：仅保留非空字符串后以空格拼接；非字符串入参（如 Base UI 的状态函数）忽略。 */
export function cx(...values: readonly unknown[]): string {
  return values
    .filter((value): value is string => typeof value === 'string' && value !== '')
    .join(' ')
}
