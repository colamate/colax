/**
 * @name sidebar.ts
 * @description 左侧全局面板入口目录（`sidebar.panel`）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  Archive,
  Blocks,
  Copy,
  Download,
  GitBranch,
  Link2,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'

import type {
  PluginDefinition,
  SessionRowActionContribution,
  SidebarPanelContribution,
} from '@widget/plugins'

/** 左侧全局面板入口目录（`sidebar.panel`）。 */
export const SIDEBAR_PANELS: readonly SidebarPanelContribution[] = [
  {
    point: 'sidebar.panel',
    id: 'extensions',
    icon: Blocks,
    label: '扩展管理',
    meta: 'Agents / Skills / MCP',
    action: 'assets',
    order: 100,
  },
  {
    point: 'sidebar.panel',
    id: 'ai-products',
    icon: Sparkles,
    label: '探索 AI 产品',
    meta: '即将上线',
    action: 'ai-products',
    order: 200,
  },
]

/** 会话行“更多”菜单目录（`session.row.action`）。 */
export const SESSION_ROW_ACTIONS: readonly SessionRowActionContribution[] = [
  {
    point: 'session.row.action',
    id: 'rename',
    icon: Pencil,
    label: '重命名',
    action: 'onRename',
    order: 100,
  },
  {
    point: 'session.row.action',
    id: 'pin',
    icon: Pin,
    label: '置顶会话',
    action: 'onPin',
    when: ({ pinned }) => !pinned,
    order: 150,
  },
  {
    point: 'session.row.action',
    id: 'unpin',
    icon: PinOff,
    label: '取消置顶',
    action: 'onUnpin',
    when: ({ pinned }) => pinned,
    order: 150,
  },
  {
    point: 'session.row.action',
    id: 'copy-id',
    icon: Copy,
    label: '复制会话 ID',
    action: 'onCopyId',
    separatorBefore: true,
    order: 200,
  },
  {
    point: 'session.row.action',
    id: 'copy-link',
    icon: Link2,
    label: '复制会话链接',
    action: 'onCopyLink',
    order: 210,
  },
  {
    point: 'session.row.action',
    id: 'fork',
    icon: GitBranch,
    label: '分叉会话',
    action: 'onFork',
    order: 250,
  },
  {
    point: 'session.row.action',
    id: 'export',
    icon: Download,
    label: '导出会话',
    action: 'onExport',
    order: 260,
  },
  {
    point: 'session.row.action',
    id: 'archive',
    icon: Archive,
    label: '归档会话',
    action: 'onArchive',
    when: ({ archived }) => !archived,
    order: 300,
  },
  {
    point: 'session.row.action',
    id: 'unarchive',
    icon: RotateCcw,
    label: '取消归档',
    action: 'onUnarchive',
    when: ({ archived }) => archived,
    order: 300,
  },
  {
    point: 'session.row.action',
    id: 'delete',
    icon: Trash2,
    label: '删除',
    action: 'onDelete',
    danger: true,
    order: 400,
  },
]

/** 侧栏插件：注册全局面板入口与会话行菜单项。 */
export const sidebarPlugin: PluginDefinition = {
  id: 'hola.sessions.sidebar',
  activate(context) {
    for (const panel of SIDEBAR_PANELS) {
      context.register('sidebar.panel', panel)
    }
    for (const action of SESSION_ROW_ACTIONS) {
      context.register('session.row.action', action)
    }
  },
}
