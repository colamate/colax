/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

export function describe(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败'
}
