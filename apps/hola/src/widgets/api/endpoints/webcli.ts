/**
 * @name webcli.ts
 * @description WebCLI 桥接接口：状态、daemon 启停、命令转发与 Chrome 扩展安装。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  WebcliCommandInput,
  WebcliCommandResult,
  WebcliInstallInfo,
  WebcliStatus,
} from '@widget/api/interface/webcli'
import { request } from '@widget/api/lib/client'

/** WebCLI 桥接接口：状态、daemon 启停、命令转发与 Chrome 扩展安装。 */
export const webcliApi = {
  webcliStatus(): Promise<{ webcli: WebcliStatus }> {
    return request<{ webcli: WebcliStatus }>('/openbot/webcli/status', { method: 'GET' })
  },

  webcliInstallInfo(): Promise<{ webcli: WebcliInstallInfo }> {
    return request<{ webcli: WebcliInstallInfo }>('/openbot/webcli/install-info', {
      method: 'GET',
    })
  },

  webcliInstall(): Promise<{ webcli: WebcliInstallInfo }> {
    return request<{ webcli: WebcliInstallInfo }>('/openbot/webcli/install', { method: 'POST' })
  },

  webcliStartDaemon(): Promise<{ webcli: WebcliStatus }> {
    return request<{ webcli: WebcliStatus }>('/openbot/webcli/daemon/start', { method: 'POST' })
  },

  webcliStopDaemon(): Promise<{ webcli: WebcliStatus }> {
    return request<{ webcli: WebcliStatus }>('/openbot/webcli/daemon/stop', { method: 'POST' })
  },

  webcliCommand(input: WebcliCommandInput): Promise<{ result: WebcliCommandResult }> {
    return request<{ result: WebcliCommandResult }>('/openbot/webcli/command', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
}
