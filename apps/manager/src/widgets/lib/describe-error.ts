/**
 * @name describe-error.ts
 * @description Manager widgets/lib/describe-error.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export function describe(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败'
}
