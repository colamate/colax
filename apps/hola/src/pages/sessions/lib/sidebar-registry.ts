/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Archive, Blocks, Copy, Pencil, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import type { AssetNavItem } from '../components/AssetNav'

/**
 * 侧栏最小注册表：全局面板导航入口与会话行“更多”菜单都由这里组装。
 * 对应上游 `sidebar.panellist` / `sidebar.workspaces.session.menu.item` 席位；
 * 单体应用不需要 Cordis slot，一个带顺序的数组即是等价物。
 * 加新入口或行按钮只改本文件，不碰外壳与行组件。
 */

/** 全局面板区的一个导航入口（图标以组件形式传递，由渲染方实例化）。 */
export interface AssetPanelEntry extends Omit<AssetNavItem, 'onOpen'> {
  order: number
}

export interface AssetPanelHandlers {
  onOpenAssets: () => void
  onOpenAiProducts: () => void
}

const ASSET_PANEL_DEFS: ReadonlyArray<
  Omit<AssetPanelEntry, 'onOpen'> & { open: keyof AssetPanelHandlers }
> = [
  {
    id: 'extensions',
    icon: Blocks,
    label: '扩展管理',
    meta: 'Agents / Skills / MCP',
    order: 100,
    open: 'onOpenAssets',
  },
  {
    id: 'ai-products',
    icon: Sparkles,
    label: '探索 AI 产品',
    meta: '即将上线',
    order: 200,
    open: 'onOpenAiProducts',
  },
]

/**
 * 组装资产导航入口（按 `order` 排序，可直接传给 `AssetNav`）。
 *
 * @param handlers 打开各面板的回调，由外壳注入
 * @returns 有序的导航入口
 */
export function assetPanelEntries(handlers: AssetPanelHandlers): AssetNavItem[] {
  return [...ASSET_PANEL_DEFS]
    .sort((left, right) => left.order - right.order)
    .map((def) => ({
      id: def.id,
      icon: def.icon,
      label: def.label,
      meta: def.meta,
      onOpen: () => handlers[def.open](),
    }))
}

/** 会话行“更多”菜单的一项（图标以组件形式传递）。 */
export interface SessionRowAction {
  id: string
  icon: LucideIcon
  label: string
  danger?: boolean
  separatorBefore?: boolean
  order: number
}

export interface SessionRowActionHandlers {
  onRename: (id: string) => void
  onCopyId: (id: string) => void
  onArchive: (id: string) => void
  onUnarchive: (id: string) => void
  onDelete: (id: string) => void
}

interface SessionRowActionDef extends Omit<SessionRowAction, 'run'> {
  run: keyof SessionRowActionHandlers
}

function rowActionDefs(archived: boolean): SessionRowActionDef[] {
  return [
    { id: 'rename', icon: Pencil, label: '重命名', order: 100, run: 'onRename' },
    {
      id: 'copy-id',
      icon: Copy,
      label: '复制会话 ID',
      separatorBefore: true,
      order: 200,
      run: 'onCopyId',
    },
    archived
      ? { id: 'unarchive', icon: RotateCcw, label: '取消归档', order: 300, run: 'onUnarchive' }
      : { id: 'archive', icon: Archive, label: '归档会话', order: 300, run: 'onArchive' },
    { id: 'delete', icon: Trash2, label: '删除', danger: true, order: 400, run: 'onDelete' },
  ]
}

/**
 * 组装会话行“更多”菜单（已按 `order` 排好，含分隔线标记）。
 * 归档行隐藏“归档”改给“取消归档”；新增操作只需在此追加一项。
 *
 * @param archived 该行是否已归档
 * @param handlers 行操作回调，由浏览器注入
 * @returns 有序的菜单项（含可直接调用的 `run`）
 */
export function sessionRowActions(
  archived: boolean,
  handlers: SessionRowActionHandlers,
): Array<SessionRowAction & { run: (id: string) => void }> {
  return rowActionDefs(archived)
    .sort((left, right) => left.order - right.order)
    .map((def) => ({ ...def, run: handlers[def.run] }))
}
