/**
 * @name sidebar-registry.ts
 * @description 侧栏贡献点装配：把插件注册表的条目转换为渲染层 props。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { AssetNavItem } from '@pages/sessions/components/AssetNav'
import type {
  SessionRowActionContribution,
  SessionRowActionHandlerKey,
  SidebarPanelContribution,
} from '@/widgets/plugins'

/**
 * 侧栏贡献点装配：把插件注册表的条目转换为渲染层 props。
 * 对应上游 `sidebar.panellist` 与 `sidebar.workspaces.session.menu.item` 席位。
 */

/** 左侧全局面板可用的打开回调。 */
export interface AssetPanelHandlers {
  onOpenAssets: () => void
  onOpenAiProducts: () => void
}

const PANEL_HANDLERS: Record<
  SidebarPanelContribution['action'],
  keyof AssetPanelHandlers
> = {
  assets: 'onOpenAssets',
  'ai-products': 'onOpenAiProducts',
}

/**
 * 组装资产导航入口（输入已按贡献点顺序排好，可直接传给 `AssetNav`）。
 *
 * @param handlers 打开各面板的回调，由外壳注入
 * @param panels `sidebar.panel` 贡献点条目
 * @returns 有序的导航入口
 */
export function assetPanelEntries(
  handlers: AssetPanelHandlers,
  panels: readonly SidebarPanelContribution[],
): AssetNavItem[] {
  return panels.map((panel) => ({
    id: panel.id,
    icon: panel.icon,
    label: panel.label,
    meta: panel.meta,
    onOpen: () => handlers[PANEL_HANDLERS[panel.action]](),
  }))
}

/** 会话行“更多”菜单的一项（图标以组件形式传递）。 */
export interface SessionRowAction {
  id: string
  icon: SessionRowActionContribution['icon']
  label: string
  danger?: boolean
  separatorBefore?: boolean
  order: number
}

/** 会话行操作回调集合，键与贡献点的 action 对齐。 */
export type SessionRowActionHandlers = Record<
  SessionRowActionHandlerKey,
  (id: string) => void
>

/** 会话行菜单上下文：归档与置顶状态决定条件菜单项。 */
export interface SessionRowActionContext {
  readonly archived: boolean
  readonly pinned?: boolean
}

/**
 * 组装会话行“更多”菜单（已按贡献点顺序排好，含分隔线标记）。
 *
 * @param context 该行的归档/置顶状态，用于过滤带 `when` 条件的条目
 * @param handlers 行操作回调，由浏览器注入
 * @param actions `session.row.action` 贡献点条目
 * @returns 有序的菜单项（含可直接调用的 `run`）
 */
export function sessionRowActions(
  context: SessionRowActionContext,
  handlers: SessionRowActionHandlers,
  actions: readonly SessionRowActionContribution[],
): Array<SessionRowAction & { run: (id: string) => void }> {
  const resolved = { archived: context.archived, pinned: context.pinned ?? false }
  return actions
    .filter((action) => action.when === undefined || action.when(resolved))
    .map((action) => ({
      id: action.id,
      icon: action.icon,
      label: action.label,
      ...(action.danger === undefined ? {} : { danger: action.danger }),
      ...(action.separatorBefore === undefined
        ? {}
        : { separatorBefore: action.separatorBefore }),
      order: action.order ?? 0,
      run: handlers[action.action],
    }))
}
