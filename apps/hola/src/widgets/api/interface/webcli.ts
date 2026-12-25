/**
 * @name webcli.ts
 * @description WebCLI 桥接域（状态、安装信息、命令）的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** WebCli_PRO 扩展连接的单个 Chrome Profile。 */
export interface WebcliProfile {
  readonly contextId: string
  readonly extensionVersion: string | null
  readonly lastSeenAt: number | null
}

/** WebCli_PRO 桥接状态（daemon + 扩展连接）。 */
export interface WebcliStatus {
  readonly enabled: boolean
  readonly daemonRunning: boolean
  readonly extensionConnected: boolean
  readonly extensionVersion: string | null
  readonly extensionCompatRange: string | null
  readonly contextId: string | null
  readonly profiles: readonly WebcliProfile[]
  readonly port: number
  readonly daemonVersion: string | null
  readonly profileRequired: boolean
  readonly error: string | null
}

/** Chrome 扩展安装信息与操作步骤。 */
export interface WebcliInstallInfo {
  readonly enabled: boolean
  readonly extensionVersion: string | null
  readonly sourceDir: string
  readonly installDir: string
  readonly sourceExists: boolean
  readonly installed: boolean
  readonly port: number
  readonly chromeExtensionsUrl: string
  readonly steps: readonly string[]
}

/** 转发给 WebCli_PRO daemon 的命令。 */
export interface WebcliCommandInput {
  readonly action: string
  readonly session?: string
  readonly timeout?: number
  readonly [key: string]: unknown
}

/** WebCli_PRO daemon 命令结果。 */
export interface WebcliCommandResult {
  readonly ok: boolean
  readonly data: unknown
  readonly page: string | null
}
