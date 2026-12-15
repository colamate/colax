/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useRef } from 'react'

import { isEditableTarget, matchSidebarShortcut } from '../../lib/sidebar-shortcuts'

/** 侧边栏快捷键动作集合。 */
export interface SidebarShortcutHandlers {
  onNewSession: () => void
  onToggleSidebar: () => void
  onSearch: () => void
  onAddWorkspace: () => void
}

/**
 * 在窗口范围监听侧边栏快捷键（Alt+Meta+N/B/K/O）。
 * 回调通过 ref 取最新值，避免父组件重渲染反复装卸监听。
 */
export function useSidebarShortcuts(handlers: SidebarShortcutHandlers): void {
  const latest = useRef(handlers)
  latest.current = handlers

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const shortcut = matchSidebarShortcut(event)
      if (shortcut === null || isEditableTarget(event.target)) return
      event.preventDefault()
      const current = latest.current
      if (shortcut === 'new-session') current.onNewSession()
      else if (shortcut === 'toggle-sidebar') current.onToggleSidebar()
      else if (shortcut === 'search') current.onSearch()
      else if (shortcut === 'add-workspace') current.onAddWorkspace()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
