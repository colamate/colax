/**
 * @name context-menu.ts
 * @description 消息右键菜单目录（`context.menu.message`）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Copy, Quote } from 'lucide-react'

import type { MessageContextMenuContribution, PluginDefinition } from '@/widgets/plugins'

/** 消息右键菜单目录（`context.menu.message`）。 */
export const MESSAGE_CONTEXT_MENU: readonly MessageContextMenuContribution[] = [
  {
    point: 'context.menu.message',
    id: 'copy',
    label: '复制',
    icon: Copy,
    action: 'copy',
    order: 100,
  },
  {
    point: 'context.menu.message',
    id: 'quote',
    label: '引用到输入框',
    icon: Quote,
    action: 'quote',
    order: 200,
  },
]

/** 消息菜单插件：注册消息右键复制与引用动作。 */
export const contextMenuPlugin: PluginDefinition = {
  id: 'hola.sessions.context-menu',
  activate(context) {
    for (const item of MESSAGE_CONTEXT_MENU) {
      context.register('context.menu.message', item)
    }
  },
}
