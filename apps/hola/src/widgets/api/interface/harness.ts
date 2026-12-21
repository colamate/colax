/**
 * @name harness.ts
 * @description Harness 聚合状态：本地计数必达，live 探针只降级。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Harness 聚合状态：本地计数必达，live 探针只降级。 */
export interface HarnessAssetCounts {
  readonly skills: number
  readonly mcpServers: number
  readonly agents: number
  readonly projects: number
  readonly tasks: number
  readonly resources: number
}

export interface HarnessCapability {
  readonly seam: string
  readonly status: 'supported' | 'degraded' | 'planned'
  readonly via: string
  readonly note: string
}

export interface HarnessStatus {
  readonly launcher: string
  readonly portalUrl: string
  readonly portal: {
    readonly online: boolean
    readonly degraded: boolean
    readonly reason?: string
  }
  readonly assets: HarnessAssetCounts
  readonly capabilities: readonly HarnessCapability[]
  readonly degraded: boolean
}
