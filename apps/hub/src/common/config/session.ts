/**
 * @name session.ts
 * @description Hub 登录态与管理令牌的全局常量；两类令牌严格隔离。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 与 Hola / ucenter / Server 共享的唯一用户登录态 Cookie 名称。 */
export const AUTH_COOKIE_NAME = 'colax.auth.v1'

/** 管理员 JWT 的本地存储键；仅用于 `/hub/admin/*` 的 Bearer 请求。 */
export const MANAGER_TOKEN_STORAGE_KEY = 'colax.hub.manager.v1'

/** 外观偏好存储键。 */
export const THEME_STORAGE_KEY = 'colax.hub.theme.v1'

/** 登录入口地址；本地开发指向 ucenter 5177，部署域名指向用户中心。 */
export function ucenterLoginUrl(target = '/'): string {
  const base =
    typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
      ? 'http://127.0.0.1:5177'
      : 'https://ucenter.colamuse.com'
  return `${base}/auth/login?target=${encodeURIComponent(target)}`
}

/** 个人中心地址。 */
export function ucenterProfileUrl(): string {
  return typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:5177/profile'
    : 'https://ucenter.colamuse.com/profile'
}
