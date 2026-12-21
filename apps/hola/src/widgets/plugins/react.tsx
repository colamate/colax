/**
 * @name react.tsx
 * @description 将插件注册表注入 React 树，供贡献点 hooks 读取。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  createContext,
  useContext,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react'

import type { PluginRegistry } from '@widget/plugins/registry'
import type { ContributionFor, ContributionPoint } from '@widget/plugins/types'

const PluginRegistryContext = createContext<PluginRegistry | null>(null)

/** 将插件注册表注入 React 树，供贡献点 hooks 读取。 */
export function PluginProvider(props: {
  registry: PluginRegistry
  children: ReactNode
}): ReactElement {
  return (
    <PluginRegistryContext.Provider value={props.registry}>
      {props.children}
    </PluginRegistryContext.Provider>
  )
}

/** 读取当前插件注册表；缺少 Provider 时直接抛错，避免静默空列表。 */
export function usePluginRegistry(): PluginRegistry {
  const registry = useContext(PluginRegistryContext)
  if (registry === null) {
    throw new Error('usePluginRegistry 必须在 PluginProvider 内使用')
  }
  return registry
}

/**
 * 订阅某贡献点的有序条目。
 *
 * @param point 贡献点名称
 * @returns 内容未变化时保持同一数组引用，避免无意义重渲染
 */
export function useContributions<K extends ContributionPoint>(
  point: K,
): readonly ContributionFor<K>[] {
  const registry = usePluginRegistry()
  return useSyncExternalStore(registry.subscribe, () => registry.getContributions(point))
}
