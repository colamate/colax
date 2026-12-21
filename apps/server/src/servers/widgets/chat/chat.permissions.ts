/**
 * @name chat.permissions.ts
 * @description 判断命令参数是否为合法权限预设 id。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 判断命令参数是否为合法权限预设 id。 */
export function isPermissionPresetId(
  value: string,
): value is 'read-only' | 'workspace-write' | 'full-access' {
  return value === 'read-only' || value === 'workspace-write' || value === 'full-access'
}
