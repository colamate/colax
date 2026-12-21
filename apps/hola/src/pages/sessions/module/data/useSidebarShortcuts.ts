/**
 * @name useSidebarShortcuts.ts
 * @description 侧边栏快捷键动作集合。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useRef } from 'react'

import { matchShortcutAction, readShortcutBindings } from '@pages/sessions/lib/shortcuts'
import { isEditableTarget } from '@pages/sessions/lib/sidebar-shortcuts'

/** 侧边栏快捷键动作集合。 */
export interface SidebarShortcutHandlers {
  onNewSession: () => void
  onToggleSidebar: () => void
  onSearch: () => void
  onAddWorkspace: () => void
  onOpenShortcuts: () => void
}

/**
 * 在窗口范围监听快捷键（默认 ⌥⌘N/B/K/O 与 ⌘/，支持自定义覆盖）。
 * 回调通过 ref 取最新值，避免父组件重渲染反复装卸监听。
 */
export function useSidebarShortcuts(handlers: SidebarShortcutHandlers): void {
  const latest = useRef(handlers)
  latest.current = handlers

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const shortcut = matchShortcutAction(event, readShortcutBindings())
      if (shortcut === null) return
      if (isEditableTarget(event.target) && shortcut !== 'shortcuts-reference') return
      event.preventDefault()
      const current = latest.current
      if (shortcut === 'new-session') current.onNewSession()
      else if (shortcut === 'toggle-sidebar') current.onToggleSidebar()
      else if (shortcut === 'search') current.onSearch()
      else if (shortcut === 'add-workspace') current.onAddWorkspace()
      else if (shortcut === 'shortcuts-reference') current.onOpenShortcuts()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
