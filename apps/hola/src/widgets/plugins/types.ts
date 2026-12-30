/**
 * @name types.ts
 * @description 贡献点条目的排序与去重基础字段。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

import type { Preferences } from '@common/config/preferences'
import type { Account } from '@widget/api/interface/auth'

/** 贡献点条目的排序与去重基础字段。 */
export interface ContributionBase {
  readonly id: string
  /** 同一贡献点内升序渲染；缺省视为 0。 */
  readonly order?: number
  /** order 相同时的优先级，升序在前；缺省视为 0。 */
  readonly priority?: number
}

/** 左侧全局面板入口；`action` 由外壳映射到具体回调，插件不持有闭包。 */
export interface SidebarPanelContribution extends ContributionBase {
  readonly point: 'sidebar.panel'
  readonly icon: LucideIcon
  readonly label: string
  readonly meta?: string
  readonly action: 'assets' | 'ai-products'
}

/** 会话行“更多”菜单动作的处理器键，由会话外壳注入实现。 */
export type SessionRowActionHandlerKey =
  | 'onRename'
  | 'onPin'
  | 'onUnpin'
  | 'onCopyId'
  | 'onCopyLink'
  | 'onFork'
  | 'onExport'
  | 'onArchive'
  | 'onUnarchive'
  | 'onDelete'

/** 会话行“更多”菜单项；`when` 决定当前行是否展示。 */
export interface SessionRowActionContribution extends ContributionBase {
  readonly point: 'session.row.action'
  readonly icon: LucideIcon
  readonly label: string
  readonly action: SessionRowActionHandlerKey
  readonly danger?: boolean
  readonly separatorBefore?: boolean
  readonly when?: (context: { archived: boolean; pinned: boolean }) => boolean
}

/** 设置分区组件收到的统一上下文，字段名与现有面板 props 保持一致。 */
export interface SettingsSectionProps {
  account: Account | null
  email: string
  preferences: Preferences
  onChange(next: Preferences): void
  onSaved?: () => void
  onOpenAssets(): void
  onSignOut(): void
}

/** 设置抽屉分区；`id` 即页签 key。 */
export interface SettingsSectionContribution extends ContributionBase {
  readonly point: 'settings.section'
  readonly label: string
  readonly icon: LucideIcon
  readonly component: ComponentType<SettingsSectionProps>
}

/** 命令分发类型：直接交 Host 执行、客户端动作或弹出选择器。 */
export type CommandKind = 'execute' | 'action' | 'popupSelect'

/** DSH 原生斜杠命令的入口元数据。 */
export interface CommandContribution extends ContributionBase {
  readonly point: 'command'
  readonly name: string
  readonly aliases: readonly string[]
  readonly description: string
  readonly kind: CommandKind
}

/** 消息右键菜单项；动作语义由消息组件解释。 */
export interface MessageContextMenuContribution extends ContributionBase {
  readonly point: 'context.menu.message'
  readonly label: string
  readonly icon: LucideIcon
  readonly action: 'copy' | 'quote'
}

/** 所有已声明的贡献点及其条目类型。 */
export interface ContributionMap {
  'sidebar.panel': SidebarPanelContribution
  'session.row.action': SessionRowActionContribution
  'settings.section': SettingsSectionContribution
  command: CommandContribution
  'context.menu.message': MessageContextMenuContribution
}

export type ContributionPoint = keyof ContributionMap
export type ContributionFor<K extends ContributionPoint> = ContributionMap[K]
export type AnyContribution = ContributionMap[ContributionPoint]

/** 插件激活上下文：注册贡献并返回当前插件的自动回收句柄。 */
export interface PluginContext {
  register<K extends ContributionPoint>(point: K, contribution: ContributionMap[K]): () => void
}

/** 一个可激活/释放的客户端插件定义。 */
export interface PluginDefinition {
  readonly id: string
  /** 注册贡献；返回的清理函数会与注册项一起在停用时执行。 */
  activate(context: PluginContext): void | (() => void)
}

/** 激活失败时记录的诊断信息，便于能力面板与测试定位。 */
export interface PluginErrorRecord {
  readonly pluginId: string
  readonly message: string
}
