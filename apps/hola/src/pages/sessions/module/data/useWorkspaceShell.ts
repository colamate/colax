/**
 * @name useWorkspaceShell.ts
 * @description 右侧栏文件请求：seq 变化时即使路径相同也重新定位。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'

import type { SessionView } from '@pages/sessions/components/SessionViewTabs'

const RIGHTBAR_STORAGE_KEY = 'colax.hola.rightbar.v1'

/** 右侧栏文件请求：seq 变化时即使路径相同也重新定位。 */
export interface RightbarFileRequest {
  path: string
  line: number | null
  seq: number
}

/**
 * 工作台外壳状态：移动端断点、对话/轨迹视图、右侧栏开关与文件打开请求。
 *
 * @param selectedId 当前会话 id；为空时强制回到对话视图
 * @returns 外壳状态与操作
 */
export function useWorkspaceShell(selectedId: string | null): {
  mobile: boolean
  view: SessionView
  setView: (view: SessionView) => void
  rightbarOpen: boolean
  setRightbarOpen: (open: boolean | ((current: boolean) => boolean)) => void
  rightbarFile: RightbarFileRequest | null
  openFileInRightbar: (path: string, line: number | null) => void
} {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const [view, setView] = useState<SessionView>('chat')
  const [rightbarOpen, setRightbarOpen] = useState(() => {
    try {
      return localStorage.getItem(RIGHTBAR_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [rightbarFile, setRightbarFile] = useState<RightbarFileRequest | null>(null)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const listener = (event: MediaQueryListEvent): void => setMobile(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  useEffect(() => {
    if (selectedId === null) setView('chat')
  }, [selectedId])

  useEffect(() => {
    try {
      localStorage.setItem(RIGHTBAR_STORAGE_KEY, rightbarOpen ? '1' : '0')
    } catch {
      // 存储不可用时仅保留本次会话状态。
    }
  }, [rightbarOpen])

  const openFileInRightbar = useCallback((path: string, line: number | null): void => {
    setRightbarFile({ path, line, seq: Date.now() })
    setRightbarOpen(true)
  }, [])

  return {
    mobile,
    view,
    setView,
    rightbarOpen,
    setRightbarOpen,
    rightbarFile,
    openFileInRightbar,
  }
}
