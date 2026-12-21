/**
 * @name workspace.ts
 * @description 托管会话目录标记：命中则视为服务端托管，不展示原始绝对路径。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 托管会话目录标记：命中则视为服务端托管，不展示原始绝对路径。 */
export function isManagedWorkspace(path: string | null): boolean {
  return path !== null && path.includes('/.dsh/workspaces/')
}
