/**
 * @name useSessionData.ts
 * @description 会话列表数据：加载会话/项目/Agent/供应商，维护选择、历史、搜索与分组。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { api } from '@widget/api/api'
import { describe } from '@widget/lib/describe-error'
import { modelLabel } from '@widget/lib/model-label'
import { filterSessions, groupSessions } from '@widget/lib/session-groups'
import { readSessionIdFromSearch, sessionUrl } from '@widget/lib/session-link'
import { resolveLoadedSelectedId } from '@pages/sessions/lib/session-selection'
import type { AgentItem } from '@widget/api/interface/assets'
import type { ProjectItem } from '@widget/api/interface/projects'
import type { ProviderItem } from '@widget/api/interface/providers'
import type { PlanStatus, SessionDetail, SessionItem } from '@widget/api/interface/sessions'
import { EMPTY_MODEL_SELECTION, type ModelSelection } from '@pages/sessions/interface/types'
import { refreshProviders, useProviders } from '@pages/sessions/module/data/provider-store'
import { permissionPresetLabel, type PermissionPresetId } from '@common/config/permissions'
import {
  readLastSessionId,
  readSessionArchiveFilter,
  readSessionView,
  readSidebarCollapsed,
  rememberSessionId,
  writeSessionArchiveFilter,
  writeSessionView,
  writeSidebarCollapsed,
  type SessionArchiveFilter,
  type SessionView,
} from '@common/config/preferences'

/**
 * 会话列表数据：加载会话/项目/Agent/供应商，维护选择、历史、搜索与分组。
 * 新建会话的本地预插入走 `claimCreatedSession`，跳过一次历史拉取。
 */
export function useSessionData(): {
  sessions: SessionItem[]
  projects: ProjectItem[]
  agents: AgentItem[]
  providers: ProviderItem[]
  loading: boolean
  error: string | null
  setError: (error: string | null) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  searchOpen: boolean
  setSearchOpen: (open: boolean) => void
  view: SessionView
  archiveFilter: SessionArchiveFilter
  collapsed: boolean
  collapsedProjects: Set<string>
  expandedSessions: Set<string>
  checked: Set<string>
  setChecked: (checked: Set<string>) => void
  selectMode: boolean
  setSelectMode: (mode: boolean) => void
  viewMenuOpen: boolean
  setViewMenuOpen: (open: boolean) => void
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  beginNewChat: () => void
  detail: SessionDetail | null
  setDetail: (detail: SessionDetail | null) => void
  selected: SessionItem | SessionDetail | null
  selectedProject: ProjectItem | null
  /** 新会话草稿态的模型选择；选中存量会话时以 selected 为准。 */
  draftModel: ModelSelection
  groups: ReturnType<typeof groupSessions>
  load: () => Promise<void>
  claimCreatedSession: (session: SessionDetail) => void
  consumeSkipHistory: (id: string) => boolean
  toggleCollapsed: () => void
  changeView: (next: SessionView) => void
  changeArchiveFilter: (next: SessionArchiveFilter) => void
  toggleProjectCollapsed: (key: string) => void
  toggleSessionExpanded: (key: string) => void
  removeProjectCollapse: (key: string) => void
  toggleCheck: (id: string, on?: boolean) => void
  chooseModel: (next: ModelSelection) => Promise<void>
  choosePermission: (preset: PermissionPresetId) => Promise<void>
  setPlanMode: (enabled: boolean) => Promise<void>
  decidePlan: (decision: PlanStatus) => Promise<void>
  saveGoal: (text: string) => Promise<string | null>
  setGoalStatus: (status: 'active' | 'paused') => Promise<string | null>
  clearGoal: () => Promise<string | null>
} {
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  // 供应商目录走共享 store，设置中的探测结果会立即反映到输入区模型选择器。
  const { providers } = useProviders()
  const [view, setView] = useState<SessionView>(() => readSessionView())
  const [archiveFilter, setArchiveFilter] = useState<SessionArchiveFilter>(() =>
    readSessionArchiveFilter(),
  )
  const [collapsed, setCollapsed] = useState(() => readSidebarCollapsed())
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchResults, setSearchResults] = useState<SessionItem[] | null>(null)
  const [selectedId, setSelectedIdState] = useState<string | null>(() =>
    readSessionIdFromSearch(window.location.search),
  )
  /** 用户显式新建会话草稿态：后台列表刷新时保持未选中，不自动跳回旧会话。 */
  const draftNewChatRef = useRef(false)
  const setSelectedId = useCallback((id: string | null) => {
    if (id !== null) draftNewChatRef.current = false
    setSelectedIdState(id)
  }, [])
  const beginNewChat = useCallback(() => {
    draftNewChatRef.current = true
    setSelectedIdState(null)
    setDetail(null)
    setDraftModel(EMPTY_MODEL_SELECTION)
  }, [])
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [draftModel, setDraftModel] = useState<ModelSelection>(EMPTY_MODEL_SELECTION)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectMode, setSelectMode] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(() => new Set())
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(() => new Set())
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(() => new Set())
  const selectSeq = useRef(0)
  const skipDetailFor = useRef<string | null>(null)
  const skipMessagesFor = useRef<string | null>(null)
  const projectsInit = useRef(false)
  /** 刚落库的新会话：列表可能因 U-01（无消息的默认标题会话不显示）暂时缺失，兜底时保留。 */
  const createdSessionRef = useRef<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [sessionResult, projectResult, agentResult] = await Promise.all([
        api.listSessions(),
        api.listProjects(),
        api.listAgents(),
        refreshProviders(),
      ])
      setSessions(sessionResult.sessions)
      setProjects(projectResult.projects)
      setAgents(agentResult.agents)
      setSelectedIdState((current) =>
        resolveLoadedSelectedId({
          current,
          sessionIds: sessionResult.sessions.map((item) => item.id),
          // 登录过期后回到原会话：上次选中的 id 仍存在时优先恢复。
          remembered: readLastSessionId(),
          draftNewChat: draftNewChatRef.current,
          createdSessionId: createdSessionRef.current,
        }),
      )
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    rememberSessionId(selectedId)
    // 切走后不再保护：只保留当前选中的新建会话。
    if (selectedId !== createdSessionRef.current) {
      createdSessionRef.current = null
    }
    // 会话选择同步到地址栏，分享链接可以直接打开同一会话。
    try {
      window.history.replaceState(
        window.history.state,
        '',
        sessionUrl(window.location.href, selectedId),
      )
    } catch {
      // 地址栏不可写时不影响会话本身。
    }
  }, [selectedId])

  useEffect(() => {
    const onPopState = (): void => {
      setSelectedId(readSessionIdFromSearch(window.location.search))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null)
      return
    }
    if (skipDetailFor.current === selectedId) {
      // 新建会话刚落库：详情已由 claimCreatedSession 预填，跳过一次拉取。
      skipDetailFor.current = null
      return
    }
    const token = ++selectSeq.current
    setError(null)
    api
      .getSession(selectedId)
      .then((result) => {
        if (token === selectSeq.current) {
          setDetail(result.session)
        }
      })
      .catch((caught: unknown) => {
        if (token === selectSeq.current) {
          setError(describe(caught))
        }
      })
  }, [selectedId])

  useEffect(() => {
    setChecked((current) => {
      const existing = new Set(sessions.map((item) => item.id))
      const next = new Set([...current].filter((id) => existing.has(id)))
      return next.size === current.size ? current : next
    })
  }, [sessions])

  useEffect(() => {
    // 对齐 Harness：灰色（未选中）工作区默认收起，只有当前会话所在工作区展开。
    if (projectsInit.current || projects.length === 0) {
      return
    }
    projectsInit.current = true
    setCollapsedProjects(
      new Set(
        projects
          .filter(
            (project) =>
              !sessions.some((item) => item.id === selectedId && item.projectId === project.id),
          )
          .map((project) => `project:${project.id}`),
      ),
    )
  }, [projects, sessions, selectedId])

  const groups = useMemo(() => {
    const source = searchResults ?? sessions
    const filtered = filterSessions(source, projects, '', archiveFilter)
    return groupSessions(filtered, projects, view)
  }, [sessions, searchResults, projects, view, archiveFilter])

  useEffect(() => {
    const term = searchQuery.trim()
    if (term === '') {
      setSearchResults(null)
      return undefined
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      api
        .searchSessions(term, 40)
        .then((result) => {
          if (!cancelled) setSearchResults(result.sessions)
        })
        .catch((caught: unknown) => {
          if (!cancelled) setError(describe(caught))
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searchQuery, setError])
  const selected =
    sessions.find((item) => item.id === selectedId) ??
    (detail !== null && detail.id === selectedId ? detail : null)
  const selectedProject = projects.find((item) => item.id === selected?.projectId) ?? null

  useEffect(() => {
    // 选中会话切换后确保其所属工作区展开；不主动收起用户手动展开的分组。
    if (selected === null) {
      return
    }
    const key = selected.projectId === null ? 'ungrouped' : `project:${selected.projectId}`
    setCollapsedProjects((current) => {
      if (!current.has(key)) {
        return current
      }
      const next = new Set(current)
      next.delete(key)
      return next
    })
  }, [selected])

  const toggleCollapsed = (): void => {
    setCollapsed((current) => {
      const next = !current
      writeSidebarCollapsed(next)
      return next
    })
  }

  const changeView = (next: SessionView): void => {
    setView(next)
    writeSessionView(next)
  }

  const changeArchiveFilter = (next: SessionArchiveFilter): void => {
    setArchiveFilter(next)
    writeSessionArchiveFilter(next)
  }

  /** 新建会话落库后调用：本地预插入并跳过一次历史拉取。 */
  const claimCreatedSession = (session: SessionDetail): void => {
    skipDetailFor.current = session.id
    skipMessagesFor.current = session.id
    createdSessionRef.current = session.id
    draftNewChatRef.current = false
    // 先插入本地会话，避免等待 load 才从欢迎页切换到对话。
    setSessions((current) => [session, ...current.filter((item) => item.id !== session.id)])
    setSelectedId(session.id)
    setDetail(session)
    setDraftModel(EMPTY_MODEL_SELECTION)
  }

  /** 聊天侧消费跳过标记：新建会话的消息历史已在本地，无需拉取。 */
  const consumeSkipHistory = useCallback((id: string): boolean => {
    if (skipMessagesFor.current === id) {
      skipMessagesFor.current = null
      return true
    }
    return false
  }, [])

  const toggleProjectCollapsed = (key: string): void => {
    setCollapsedProjects((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
    // 折叠分组重置其水位线展开状态（对齐 Harness：折叠即回到初始 5 条）。
    setExpandedSessions((current) => {
      if (!current.has(key)) {
        return current
      }
      const next = new Set(current)
      next.delete(key)
      return next
    })
  }

  const toggleSessionExpanded = (key: string): void => {
    setExpandedSessions((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  /** 项目删除后清理其折叠状态，避免残留不可见的分组键。 */
  const removeProjectCollapse = (key: string): void => {
    setCollapsedProjects((current) => {
      if (!current.has(key)) {
        return current
      }
      const next = new Set(current)
      next.delete(key)
      return next
    })
  }

  const toggleCheck = (id: string, on?: boolean): void => {
    setChecked((current) => {
      const next = new Set(current)
      const shouldCheck = on ?? !next.has(id)
      if (shouldCheck) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }

  const chooseModel = async (next: ModelSelection): Promise<void> => {
    if (selectedId === null) {
      // 新建会话尚未落库：先写入草稿模型参数，首次发送创建会话时一并提交。
      setDraftModel({ ...next })
      toast.success(
        next.providerKind === null && next.model === null
          ? '已跟随默认模型'
          : `已切换为 ${modelLabel(next.providerKind, next.model)}`,
      )
      return
    }
    try {
      await api.updateSession(selectedId, {
        providerKind: next.providerKind,
        model: next.model,
        reasoningEffort: next.reasoningEffort,
        contextWindow: next.contextWindow,
        maxOutput: next.maxOutput,
      })
      await load()
      const result = await api.getSession(selectedId)
      setDetail(result.session)
      toast.success(
        next.providerKind === null && next.model === null
          ? '已跟随默认模型'
          : `已切换为 ${modelLabel(next.providerKind, next.model)}`,
      )
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const choosePermission = async (preset: PermissionPresetId): Promise<void> => {
    if (selectedId === null) {
      return
    }
    try {
      await api.updateSession(selectedId, { permissionPreset: preset })
      await load()
      const result = await api.getSession(selectedId)
      setDetail(result.session)
      toast.success(`已切换为 ${permissionPresetLabel(preset)}`)
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const refreshSelected = async (): Promise<void> => {
    if (selectedId === null) return
    await load()
    const result = await api.getSession(selectedId)
    setDetail(result.session)
  }

  const setPlanMode = async (enabled: boolean): Promise<void> => {
    if (selectedId === null) return
    try {
      await api.setPlanMode(selectedId, enabled)
      await refreshSelected()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const decidePlan = async (decision: PlanStatus): Promise<void> => {
    if (selectedId === null) return
    try {
      await api.decidePlan(selectedId, decision)
      await refreshSelected()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const saveGoal = async (text: string): Promise<string | null> => {
    if (selectedId === null) return '会话尚未选择'
    const trimmed = text.trim()
    if (trimmed === '') return '目标内容不能为空'
    try {
      await api.setGoal(selectedId, trimmed)
      await refreshSelected()
      return null
    } catch (caught) {
      const message = describe(caught)
      setError(message)
      return message
    }
  }

  const setGoalStatus = async (status: 'active' | 'paused'): Promise<string | null> => {
    if (selectedId === null) return '会话尚未选择'
    try {
      await api.setGoalStatus(selectedId, status)
      await refreshSelected()
      return null
    } catch (caught) {
      const message = describe(caught)
      setError(message)
      return message
    }
  }

  const clearGoal = async (): Promise<string | null> => {
    if (selectedId === null) return '会话尚未选择'
    try {
      await api.clearGoal(selectedId)
      await refreshSelected()
      return null
    } catch (caught) {
      const message = describe(caught)
      setError(message)
      return message
    }
  }

  return {
    sessions,
    projects,
    agents,
    providers,
    loading,
    error,
    setError,
    searchQuery,
    setSearchQuery,
    searchOpen,
    setSearchOpen,
    view,
    archiveFilter,
    collapsed,
    collapsedProjects,
    expandedSessions,
    checked,
    setChecked,
    selectMode,
    setSelectMode,
    viewMenuOpen,
    setViewMenuOpen,
    sidebarOpen,
    setSidebarOpen,
    selectedId,
    setSelectedId,
    beginNewChat,
    detail,
    setDetail,
    selected,
    selectedProject,
    draftModel,
    groups,
    load,
    claimCreatedSession,
    consumeSkipHistory,
    toggleCollapsed,
    changeView,
    changeArchiveFilter,
    toggleProjectCollapsed,
    toggleSessionExpanded,
    removeProjectCollapse,
    toggleCheck,
    chooseModel,
    choosePermission,
    setPlanMode,
    decidePlan,
    saveGoal,
    setGoalStatus,
    clearGoal,
  }
}
