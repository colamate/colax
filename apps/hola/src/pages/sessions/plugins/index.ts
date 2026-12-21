/**
 * @name index.ts
 * @description 会话工作台内置插件清单：按固定顺序激活，贡献点互不直接依赖。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { PluginRegistry, type PluginDefinition } from '@widget/plugins'
import { commandsPlugin } from '@pages/sessions/plugins/commands'
import { contextMenuPlugin } from '@pages/sessions/plugins/context-menu'
import { settingsPlugin } from '@pages/sessions/plugins/settings'
import { sidebarPlugin } from '@pages/sessions/plugins/sidebar'

/** 会话工作台内置插件清单：按固定顺序激活，贡献点互不直接依赖。 */
export const SESSION_PLUGINS: readonly PluginDefinition[] = [
  sidebarPlugin,
  settingsPlugin,
  commandsPlugin,
  contextMenuPlugin,
]

/**
 * 创建并激活会话工作台插件注册表。
 *
 * @returns 已加载内置插件的独立注册表实例（每次调用互不共享状态）
 */
export function createSessionPluginRegistry(): PluginRegistry {
  const registry = new PluginRegistry()
  for (const plugin of SESSION_PLUGINS) {
    registry.activate(plugin)
  }
  return registry
}
