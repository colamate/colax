/**
 * @name useSessionMutations.ts
 * @description 会话变更操作：重命名、归档/恢复、删除、复制链接、项目增删改。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { api } from '@widget/api/api'
import { copyText } from '@widget/lib/clipboard'
import { describe } from '@widget/lib/describe-error'
import { sessionUrl } from '@widget/lib/session-link'
import type { ProjectItem } from '@widget/api/interface/projects'
import type { PendingConfirm, ProjectValues, SettingsTab } from '@pages/sessions/interface/types'
import type { useSessionData } from '@pages/sessions/module/data/useSessionData'
import type { useSessionChat } from '@pages/sessions/module/chat/useSessionChat'
import { shouldResetConversationForSelection } from '@pages/sessions/lib/session-selection'

type SessionData = ReturnType<typeof useSessionData>
type SessionChat = ReturnType<typeof useSessionChat>

/**
 * 会话变更操作：重命名、归档/恢复、删除、复制链接、项目增删改。
 * 数据层与聊天层通过参数传入，本 hook 只做编排与弹窗状态。
 */
export function useSessionMutations(options: {
  data: SessionData
  chat: Pick<SessionChat, 'startDraft' | 'resetForSelect'>
}): {
  renameOpen: boolean
  setRenameOpen: (open: boolean) => void
  renameValue: string
  setRenameValue: (value: string) => void
  projectRename: { id: string; value: string } | null
  setProjectRename: (value: { id: string; value: string } | null) => void
  editingProject: ProjectItem | null
  setEditingProject: (project: ProjectItem | null) => void
  projectOpen: boolean
  setProjectOpen: (open: boolean) => void
  confirm: PendingConfirm | null
  setConfirm: (confirm: PendingConfirm | null) => void
  configOpen: boolean
  setConfigOpen: (open: boolean) => void
  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void
  settingsTab: SettingsTab
  setSettingsTab: (tab: SettingsTab) => void
  assetsOpen: boolean
  setAssetsOpen: (open: boolean) => void
  aiProductsOpen: boolean
  setAiProductsOpen: (open: boolean) => void
  inspectorOpen: boolean
  setInspectorOpen: (open: boolean) => void
  openSettings: (tab: SettingsTab) => void
  newChat: (project?: ProjectItem | null) => void
  pickSession: (id: string) => void
  openRename: (id?: string) => void
  closeRename: () => void
  saveRename: () => Promise<void>
  saveProjectRename: () => Promise<void>
  saveProjectEdit: (values: ProjectValues) => Promise<void>
  createProject: (values: ProjectValues) => Promise<void>
  confirmDelete: (ids: readonly string[]) => void
  confirmDeleteActive: () => void
  confirmDeleteProject: (project: ProjectItem) => void
  copySessionId: (id: string) => void
  copySessionLink: (id: string) => void
  pinSession: (id: string, pinned: boolean) => Promise<void>
  forkSession: (id: string) => Promise<void>
  archiveSession: (id: string) => Promise<void>
  unarchiveSession: (id: string) => Promise<void>
  toggleArchive: () => Promise<void>
  copyId: () => Promise<void>
  copyLink: () => Promise<void>
} {
  const { data, chat } = options
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [projectRename, setProjectRename] = useState<{ id: string; value: string } | null>(null)
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null)
  const [projectOpen, setProjectOpen] = useState(false)
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account')
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [aiProductsOpen, setAiProductsOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)

  const openSettings = (tab: SettingsTab): void => {
    setSettingsTab(tab)
    setSettingsOpen(true)
    data.setSidebarOpen(false)
  }

  const newChat = (project?: ProjectItem | null): void => {
    // 草稿不落库：首次发送时才创建会话，避免误点产生空记录。
    chat.startDraft(project?.id ?? null, project?.path ?? null)
    data.beginNewChat()
    data.setSidebarOpen(false)
    setConfigOpen(false)
  }

  const pickSession = (id: string): void => {
    if (data.selectMode) {
      data.toggleCheck(id)
      return
    }
    // 重复点击当前会话时不要清空聊天区，否则 selectedId 未变化不会重新拉取历史，
    // 界面会退化成欢迎页。
    if (shouldResetConversationForSelection(data.selectedId, id)) {
      data.setSelectedId(id)
      chat.resetForSelect()
    }
    data.setSidebarOpen(false)
  }

  const openRename = (id?: string): void => {
    const targetId = id ?? data.selected?.id ?? null
    if (targetId === null) {
      return
    }
    const target = data.sessions.find((item) => item.id === targetId) ?? data.selected
    setRenameId(targetId)
    setRenameValue(target?.title ?? '')
    setRenameOpen(true)
  }

  /** 关闭重命名弹窗并清除待重命名会话。 */
  const closeRename = (): void => {
    setRenameId(null)
    setRenameOpen(false)
  }

  const saveRename = async (): Promise<void> => {
    if (renameId === null) {
      return
    }
    const title = renameValue.trim()
    if (title === '') {
      toast.error('标题不能为空')
      return
    }
    try {
      await api.updateSession(renameId, { title })
      setRenameOpen(false)
      setRenameId(null)
      await data.load()
      toast.success('标题已更新')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const saveProjectRename = async (): Promise<void> => {
    if (projectRename === null) {
      return
    }
    const name = projectRename.value.trim()
    if (name === '') {
      toast.error('工作区名称不能为空')
      return
    }
    try {
      await api.updateProject(projectRename.id, { name })
      setProjectRename(null)
      await data.load()
      toast.success('工作区已重命名')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const saveProjectEdit = async (values: ProjectValues): Promise<void> => {
    if (editingProject === null) {
      return
    }
    try {
      await api.updateProject(editingProject.id, {
        name: values.name,
        path: values.path,
        description: values.description ?? null,
      })
      setEditingProject(null)
      await data.load()
      toast.success('工作区已更新')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const createProject = async (values: ProjectValues): Promise<void> => {
    try {
      await api.createProject({
        name: values.name,
        path: values.path,
        description: values.description,
      })
      setProjectOpen(false)
      data.changeView('project')
      await data.load()
      toast.success('工作区已创建')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const confirmDelete = (ids: readonly string[]): void => {
    if (ids.length === 0) {
      return
    }
    setConfirm({
      title: ids.length === 1 ? '删除这个会话？' : `删除选中的 ${ids.length} 个会话？`,
      description: '会话目录与数据库记录都会被删除；数据库采用软删除，便于后续审计。',
      confirmText: '删除',
      onConfirm: async () => {
        try {
          await api.deleteSessions(ids)
          if (data.selectedId !== null && ids.includes(data.selectedId)) {
            data.setSelectedId(null)
          }
          data.setChecked(new Set())
          data.setSelectMode(false)
          await data.load()
          data.setDetail(null)
          toast.success('会话已删除')
        } catch (caught) {
          toast.error(describe(caught))
        } finally {
          setConfirm(null)
        }
      },
    })
  }

  /** 删除当前选中的会话（顶栏更多菜单入口）。 */
  const confirmDeleteActive = (): void => {
    if (data.selected !== null) {
      confirmDelete([data.selected.id])
    }
  }

  /** 从行菜单归档会话；附带撤销，避免误触后找不到入口。 */
  const archiveSession = async (id: string): Promise<void> => {
    try {
      await api.updateSession(id, { status: 'archived' })
      toast.success('已归档', {
        action: { label: '撤销', onClick: () => void unarchiveSession(id) },
      })
      await data.load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  /** 置顶/取消置顶会话：更新后刷新侧栏，服务端与客户端均按置顶优先排序。 */
  const pinSession = async (id: string, pinned: boolean): Promise<void> => {
    try {
      await api.updateSession(id, { pinned })
      await data.load()
      toast.success(pinned ? '已置顶' : '已取消置顶')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  /** 分叉会话：复制事件历史与附件后选中新会话。 */
  const forkSession = async (id: string): Promise<void> => {
    try {
      const result = await api.forkSession(id)
      await data.load()
      data.setSelectedId(result.session.id)
      chat.resetForSelect()
      toast.success('已分叉会话')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  /** 从行菜单恢复已归档会话。 */
  const unarchiveSession = async (id: string): Promise<void> => {
    try {
      await api.updateSession(id, { status: 'active' })
      toast.success('已恢复')
      await data.load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  /** 行菜单复制会话 ID（关闭菜单后直接复制，不打开对话框）。 */
  const copySessionId = useCallback((id: string): void => {
    copyText(id)
  }, [])

  /** 行菜单复制会话链接（关闭菜单后直接复制，不打开对话框）。 */
  const copySessionLink = useCallback((id: string): void => {
    copyText(sessionUrl(window.location.href, id))
  }, [])

  const confirmDeleteProject = (project: ProjectItem): void => {
    setConfirm({
      title: `删除工作区「${project.name}」？`,
      description: '工作区下的会话会保留并移到默认工作区，工作区本身不可恢复。',
      confirmText: '删除',
      onConfirm: async () => {
        try {
          await api.deleteProject(project.id)
          data.removeProjectCollapse(`project:${project.id}`)
          await data.load()
          toast.success('工作区已删除')
        } catch (caught) {
          toast.error(describe(caught))
        } finally {
          setConfirm(null)
        }
      },
    })
  }

  const toggleArchive = async (): Promise<void> => {
    if (data.selected === null) {
      return
    }
    try {
      const next = data.selected.status === 'active' ? 'archived' : 'active'
      await api.updateSession(data.selected.id, { status: next })
      toast.success(next === 'archived' ? '已归档' : '已恢复')
      await data.load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const copyId = async (): Promise<void> => {
    if (data.selected === null) {
      return
    }
    try {
      await navigator.clipboard.writeText(data.selected.id)
      toast.success('会话 ID 已复制')
    } catch {
      toast.error('复制失败，请手动选择文本')
    }
  }

  const copyLink = async (): Promise<void> => {
    if (data.selected === null) {
      return
    }
    try {
      await navigator.clipboard.writeText(sessionUrl(window.location.href, data.selected.id))
      toast.success('会话链接已复制')
    } catch {
      toast.error('复制失败，请手动选择文本')
    }
  }

  return {
    renameOpen,
    setRenameOpen,
    renameValue,
    setRenameValue,
    projectRename,
    setProjectRename,
    editingProject,
    setEditingProject,
    projectOpen,
    setProjectOpen,
    confirm,
    setConfirm,
    configOpen,
    setConfigOpen,
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    setSettingsTab,
    assetsOpen,
    setAssetsOpen,
    aiProductsOpen,
    setAiProductsOpen,
    inspectorOpen,
    setInspectorOpen,
    openSettings,
    newChat,
    pickSession,
    openRename,
    closeRename,
    saveRename,
    saveProjectRename,
    saveProjectEdit,
    createProject,
    confirmDelete,
    confirmDeleteActive,
    confirmDeleteProject,
    copySessionId,
    copySessionLink,
    pinSession,
    forkSession,
    archiveSession,
    unarchiveSession,
    toggleArchive,
    copyId,
    copyLink,
  }
}
