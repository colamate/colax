/**
 * @name index.ts
 * @description 官网 Cloudflare Worker：将 www 归一到主域并透传静态资源请求。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 官网主域，所有 SEO 规范链接均指向该域名。 */
export const CANONICAL_HOST = 'colamuse.com'

/** 需要 308 重定向到主域的 www 域名。 */
export const WWW_HOST = `www.${CANONICAL_HOST}`

/** 静态资源绑定；`wrangler.jsonc` 的 `assets.binding` 会注入该对象。 */
export interface AssetFetcher {
  fetch(request: Request): Promise<Response>
}

export interface WebsiteEnv {
  ASSETS: AssetFetcher
}

/**
 * 计算 www 到主域的规范化重定向地址。
 *
 * @param url 当前请求的完整 URL
 * @returns 仅命中 www 主机时返回目标 URL，其余主机返回 undefined
 */
export function canonicalRedirect(url: URL): string | undefined {
  if (url.hostname !== WWW_HOST) return undefined
  return `https://${CANONICAL_HOST}${url.pathname}${url.search}`
}

export default {
  async fetch(request: Request, env: WebsiteEnv): Promise<Response> {
    const target = canonicalRedirect(new URL(request.url))
    if (target !== undefined) return Response.redirect(target, 308)
    return env.ASSETS.fetch(request)
  },
}
