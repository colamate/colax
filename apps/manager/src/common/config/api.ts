/**
 * @name api.ts
 * @description 管理端 API 基地址；本地直连 Server，部署域名走同源 `/colax-api` 代理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 解析管理端 API 基地址。
 *
 * @param hostname 当前页面主机名
 * @param configured 构建期 `VITE_API_BASE` 覆盖值
 * @returns 去掉末尾斜杠的 API 基地址
 */
export function resolveApiBase(hostname: string, configured: string | undefined): string {
  const loopback = hostname === '127.0.0.1' || hostname === 'localhost'
  return (configured ?? (loopback ? 'http://127.0.0.1:3000' : '/colax-api')).replace(/\/$/, '')
}

const hostname = typeof location === 'undefined' ? '127.0.0.1' : location.hostname

/** 管理端 API 基地址；末尾斜杠统一去掉，便于拼接路径。 */
export const apiBase = resolveApiBase(hostname, import.meta.env.VITE_API_BASE)
