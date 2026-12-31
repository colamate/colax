/**
 * @name session.ts
 * @description 用户中心登录态 Cookie 与本地镜像的全局常量。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 与 Hola / Server 共享的唯一登录态 Cookie 名称。 */
export const AUTH_COOKIE_NAME = 'colax.auth.v1'

/** 登录态 Cookie 有效期（秒）：30 天，与 refresh token 生命周期一致。 */
export const AUTH_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

/** 本地镜像存储键；Cookie 仍是事实源。 */
export const SESSION_STORAGE_KEY = 'colax.ucenter.session.v1'

/** 外观偏好存储键。 */
export const THEME_STORAGE_KEY = 'colax.ucenter.theme.v1'

/** 部署域名下共享登录态的父域；本地回环不设置 Domain。 */
export const SHARED_AUTH_COOKIE_DOMAIN = 'colamuse.com'
