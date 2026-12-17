/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 判断命令参数是否为合法权限预设 id。 */
export function isPermissionPresetId(
  value: string,
): value is 'read-only' | 'workspace-write' | 'full-access' {
  return value === 'read-only' || value === 'workspace-write' || value === 'full-access'
}
