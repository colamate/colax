/**
 * @name ucenter.ts
 * @description 个人中心独立站点地址与常用入口链接。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { platform } from '@widget/platform'

/** 生产个人中心站点；本地 Web 开发指向同机 5177 便于联调。 */
export const UCENTER_PRODUCTION_BASE = 'https://ucenter.colamuse.com'
export const UCENTER_LOCAL_BASE = 'http://127.0.0.1:5177'

/**
 * 解析个人中心站点基地址。
 *
 * 桌面端与部署域名固定走生产站点；仅本地 Web 回环开发时切到 5177，
 * 可通过 `VITE_UCENTER_BASE_URL` 覆盖用于联调其它环境。
 *
 * @param hostname 当前页面 hostname
 * @param isWeb 是否为 Web 端
 * @param override 构建期覆盖值
 * @returns 不含尾部斜杠的站点基地址
 */
export function resolveUcenterBaseUrl(hostname: string, isWeb: boolean, override?: string): string {
  if (override !== undefined && override.trim() !== '') return override.trim().replace(/\/+$/, '')
  if (isWeb && (hostname === '127.0.0.1' || hostname === 'localhost')) return UCENTER_LOCAL_BASE
  return UCENTER_PRODUCTION_BASE
}

/** 拼接个人中心子路径，避免调用方手工拼斜杠。 */
export function ucenterUrl(base: string, path: '/profile' | '/security' | '/verify'): string {
  return `${base.replace(/\/+$/, '')}${path}`
}

const currentHostname = typeof location === 'undefined' ? '127.0.0.1' : location.hostname

/** 当前环境使用的个人中心基地址。 */
export const UCENTER_BASE_URL = resolveUcenterBaseUrl(
  currentHostname,
  platform.name === 'web',
  import.meta.env.VITE_UCENTER_BASE_URL,
)

/** 个人资料与安全设置入口。 */
export const UCENTER_PROFILE_URL = ucenterUrl(UCENTER_BASE_URL, '/profile')
/** 邮箱验证入口。 */
export const UCENTER_VERIFY_URL = ucenterUrl(UCENTER_BASE_URL, '/verify')
