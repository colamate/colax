/**
 * @name chat.notices.ts
 * @description 将 DSH 的命令/压缩/审批/子代理事件投影为可展示的语义卡片。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ChatNotice } from '@widget/chat/chat.types.js'

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function str(data: Record<string, unknown>, key: string): string {
  const value = data[key]
  return typeof value === 'string' ? value : ''
}

/** 将 DSH 的命令/压缩/审批/子代理事件投影为可展示的语义卡片。 */
export function noticeFromEvent(type: string, rawData: unknown): ChatNotice | null {
  const data = asRecord(rawData)
  if (type === 'command/run') {
    const name = str(data, 'name')
    return {
      kind: 'command',
      status: 'running',
      title: name === '' ? '执行命令' : `/${name}`,
      detail: str(data, 'args') || undefined,
    }
  }
  if (type === 'command/done') {
    const kind = str(data, 'kind')
    return {
      kind: 'command',
      status: kind === 'error' ? 'error' : 'done',
      title: '命令执行完成',
      detail: str(data, 'text') || undefined,
    }
  }
  // 上下文压缩是模型侧内部过程，不进入对话流；仅保留失败提示，避免刷屏与误解。
  if (type === 'compaction/start') {
    return null
  }
  if (type === 'compaction/end') {
    const error = asRecord(data.error)
    if (Object.keys(error).length === 0) {
      return null
    }
    return {
      kind: 'compaction',
      status: 'error',
      title: '上下文压缩失败',
      detail: str(error, 'message') || undefined,
    }
  }
  if (type === 'approval/asked') {
    const toolName = str(data, 'toolName')
    return {
      kind: 'approval',
      status: 'running',
      title: `等待审批：${toolName === '' ? '工具调用' : toolName}`,
      detail: str(data, 'reason') || undefined,
    }
  }
  if (type === 'approval/decided') {
    return {
      kind: 'approval',
      status: 'done',
      title: '审批已处理',
      detail: str(data, 'outcome') || undefined,
    }
  }
  if (type === 'subagent/descriptor') {
    const name = str(data, 'name') || str(data, 'label') || str(data, 'description')
    const subagentId = str(data, 'childSessionId') || str(data, 'sessionId') || str(data, 'id')
    return {
      kind: 'subagent',
      status: 'running',
      title: name === '' ? '子代理运行中' : `子代理：${name}`,
      ...(subagentId === '' ? {} : { subagentId }),
    }
  }
  if (type === 'subagent/settled') {
    const subagentId = str(data, 'childSessionId') || str(data, 'sessionId') || str(data, 'id')
    return {
      kind: 'subagent',
      status: 'done',
      title: '子代理已结束',
      detail: str(data, 'outcome') || undefined,
      ...(subagentId === '' ? {} : { subagentId }),
    }
  }
  return null
}

/**
 * 将顶层 `subagent.started` / `subagent.finished` 通知映射为语义卡片。
 *
 * @param method JSON-RPC 通知方法名
 * @param rawParams 通知参数
 * @param rootSessionId 当前流所属的根会话 id；只接受委派给本会话的通知
 * @returns 卡片内容；无关或参数不全时返回 null
 */
export function subagentNotice(
  method: string,
  rawParams: unknown,
  rootSessionId: string,
): ChatNotice | null {
  const params = asRecord(rawParams)
  if (str(params, 'parentSessionId') !== rootSessionId) return null
  const child = str(params, 'childSessionId')
  if (method === 'subagent.started') {
    return {
      kind: 'subagent',
      status: 'running',
      title: '子代理运行中',
      detail: child === '' ? undefined : `会话 ${child.slice(0, 8)}`,
      ...(child === '' ? {} : { subagentId: child }),
    }
  }
  if (method === 'subagent.finished') {
    const failed = str(params, 'status') === 'error'
    const provider = str(params, 'provider')
    const stopReason = str(params, 'stopReason')
    const detail = [provider, stopReason].filter((item) => item !== '').join(' · ')
    return {
      kind: 'subagent',
      status: failed ? 'error' : 'done',
      title: failed ? '子代理运行失败' : '子代理已结束',
      ...(detail === '' ? {} : { detail }),
      ...(child === '' ? {} : { subagentId: child }),
    }
  }
  return null
}
