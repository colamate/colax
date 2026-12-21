/**
 * @name harness.remote.ts
 * @description 与每用户 Harness Host 的只读 HTTP 探针。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 与每用户 Harness Host 的只读 HTTP 探针。
 *
 * 完整能力面走 Typert WebSocket（`ctx.remote.*`），浏览器直连 Host；
 * Server 只做轻量聚合：本地 DB 是产品元数据的事实源，Host 健康是
 * best-effort 的 live 点缀，探针失败一律降级为 `degraded`，绝不抛 500。
 */

export interface HostHealth {
  userId: string | null
  portalUrl: string | null
  credentialWarnings: unknown[]
}

export interface HealthProbe {
  online: boolean
  degraded: boolean
  health?: HostHealth
  reason?: string
}

/**
 * 带超时的 JSON 抓取，超时或非 2xx 一律抛错，由调用方降级。
 *
 * @param url 目标地址
 * @param timeoutMs 超时毫秒数
 * @returns 解析后的 JSON 体
 * @throws 超时、网络失败或非 2xx 时抛出 Error
 */
export async function fetchJson(url: string, timeoutMs = 5_000): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref()
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      throw new Error(`Host probe failed: HTTP ${String(response.status)}`)
    }
    return (await response.json()) as unknown
  } catch (caught) {
    throw caught instanceof Error ? caught : new Error('Host probe failed')
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 探测 Host 的凭据体检接口。
 *
 * @param baseUrl Host 根地址（含 token 时由调用方事先拼好，此处只拼路径）
 * @param timeoutMs 超时毫秒数
 * @returns 在线时返回健康体并标记 online，失败时返回 degraded 原因
 */
export async function probeHostHealth(baseUrl: string, timeoutMs = 5_000): Promise<HealthProbe> {
  const target = baseUrl.replace(/\/$/, '')
  try {
    const body = (await fetchJson(`${target}/api/colax/health`, timeoutMs)) as Partial<HostHealth>
    return {
      online: true,
      degraded: false,
      health: {
        userId: typeof body.userId === 'string' ? body.userId : null,
        portalUrl: typeof body.portalUrl === 'string' ? body.portalUrl : null,
        credentialWarnings: Array.isArray(body.credentialWarnings) ? body.credentialWarnings : [],
      },
    }
  } catch (caught) {
    return {
      online: false,
      degraded: true,
      reason: caught instanceof Error ? caught.message : 'Host unreachable',
    }
  }
}
