/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 托管会话目录标记：命中则视为服务端托管，不展示原始绝对路径。 */
export function isManagedWorkspace(path: string | null): boolean {
  return path !== null && path.includes('/.dsh/workspaces/')
}
