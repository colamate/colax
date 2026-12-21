/**
 * @name sidebar-shortcuts.ts
 * @description 侧边栏快捷键标识：与上游 ui-workspace / ui-sidebar 的默认键位保持一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 侧边栏快捷键标识：与上游 ui-workspace / ui-sidebar 的默认键位保持一致。 */
export type SidebarShortcutId = 'new-session' | 'toggle-sidebar' | 'search' | 'add-workspace'

/** 快捷键匹配所需的最小键盘事件字段，便于纯函数测试。 */
export interface ShortcutKeyboardEvent {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
  readonly isComposing?: boolean
}

const SHORTCUTS: Readonly<Record<SidebarShortcutId, { readonly key: string; readonly hint: string }>> =
  {
    'new-session': { key: 'n', hint: '⌥⌘N' },
    'toggle-sidebar': { key: 'b', hint: '⌥⌘B' },
    search: { key: 'k', hint: '⌥⌘K' },
    'add-workspace': { key: 'o', hint: '⌥⌘O' },
  }

/**
 * 把键盘事件映射到侧边栏动作。
 * 统一接受 Meta+Alt（macOS）与 Ctrl+Alt（Windows/Linux），忽略输入法组合态与带 Shift 的组合。
 *
 * @param event 键盘事件
 * @returns 命中的动作；未命中返回 null
 */
export function matchSidebarShortcut(
  event: Pick<ShortcutKeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & {
    isComposing?: boolean
  },
): SidebarShortcutId | null {
  if (event.isComposing === true || event.shiftKey) return null
  if (!(event.metaKey || event.ctrlKey) || !event.altKey) return null
  const key = event.key.toLowerCase()
  for (const id of Object.keys(SHORTCUTS) as SidebarShortcutId[]) {
    if (SHORTCUTS[id].key === key) return id
  }
  return null
}

/**
 * 快捷键在 tooltip / 按钮提示中的展示文案。
 *
 * @param id 动作标识
 * @returns 如 `⌥⌘N` 的提示
 */
export function sidebarShortcutHint(id: SidebarShortcutId): string {
  return SHORTCUTS[id].hint
}

/** 焦点位于可编辑控件时，快捷键不抢占文本输入。 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (target instanceof HTMLElement === false) return false
  if (target.isContentEditable) return true
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select'
}
