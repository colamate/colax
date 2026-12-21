/**
 * @name provider-store.ts
 * @description 供应商目录的单一数据源。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useSyncExternalStore } from 'react'

import { api } from '../../../../widgets/api/api'
import type { ProviderItem } from '../../../../widgets/api/interface/providers'
import { describe } from '../../../../widgets/lib/describe-error'

/**
 * 供应商目录的单一数据源。
 * 会话输入区、设置里的供应商与模型管理都订阅这里，避免各自拉取后出现数量不一致。
 */
interface ProviderState {
  providers: ProviderItem[]
  loading: boolean
  error: string | null
}

let state: ProviderState = { providers: [], loading: false, error: null }
const listeners = new Set<() => void>()
// 只允许最后一次请求落地，防止并发探测的旧响应覆盖新目录。
let requestSeq = 0

function publish(next: ProviderState): void {
  state = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): ProviderState {
  return state
}

/**
 * 重新拉取供应商目录并广播给所有订阅者。
 * 写操作（保存、探测、删除）完成后必须调用，保证模型选择器同步刷新。
 *
 * @returns 最新供应商列表
 * @throws 请求失败时抛出，由调用方决定是否提示
 */
export async function refreshProviders(): Promise<ProviderItem[]> {
  const seq = ++requestSeq
  publish({ ...state, loading: true })
  try {
    const result = await api.listProviders()
    if (seq === requestSeq) {
      publish({ providers: result.providers, loading: false, error: null })
    }
    return result.providers
  } catch (caught) {
    if (seq === requestSeq) {
      publish({ ...state, loading: false, error: describe(caught) })
    }
    throw caught
  }
}

/**
 * 直接写入目录快照，供无法走 HTTP 回读的本地合并使用。
 *
 * @param providers 最新供应商列表
 */
export function setProviders(providers: ProviderItem[]): void {
  publish({ providers, loading: false, error: null })
}

/**
 * 读取当前供应商目录（非 React 场景使用）。
 *
 * @returns 当前快照
 */
export function getProviders(): ProviderItem[] {
  return state.providers
}

/**
 * 订阅供应商目录；兼容 SSR 的 getServerSnapshot 复用同一快照。
 *
 * @returns 目录、加载态、错误与刷新方法
 */
export function useProviders(): ProviderState & { refresh: () => Promise<ProviderItem[]> } {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return { ...snapshot, refresh: refreshProviders }
}
