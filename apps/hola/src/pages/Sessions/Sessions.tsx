/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  Archive,
  ArrowUp,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Folder,
  FolderPlus,
  Link2,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Square,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User,
  Wrench,
} from 'lucide-react'
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { toast } from 'sonner'

import { Alert } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Markdown } from '@/components/ui/markdown'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { Brand } from '../../widgets/components/Brand/Brand'
import {
  api,
  type AgentItem,
  type AuthState,
  type ChatFrame,
  type ChatMessage,
  type MeResponse,
  type ProjectItem,
  type ProviderItem,
  type SessionDetail,
  type SessionItem,
} from '../../widgets/apis/client'
import {
  readSessionView,
  readSidebarCollapsed,
  writeSessionView,
  writeSidebarCollapsed,
  type Preferences,
  type SessionView,
} from '../../widgets/constants/preferences'
import { groupConversation, turnText } from '../../widgets/libs/chat-turns'
import { describe } from '../../widgets/libs/describe-error'
import { readSessionIdFromSearch, sessionUrl } from '../../widgets/libs/session-link'
import styles from './Sessions.module.css'
import { groupSessions, type GroupableSession } from '../../widgets/libs/session-groups'
import { SettingsDrawer, type SettingsTab } from './SettingsDrawer'

const Assets = lazy(() => import('../Assets/Assets').then((module) => ({ default: module.Assets })))

interface AttachmentDraft {
  name: string
  path: string
  kind: 'file' | 'image' | 'link'
}

interface ProjectValues {
  name: string
  path: string
  description?: string
}

interface PendingConfirm {
  title: string
  description: string
  confirmText: string
  onConfirm: () => Promise<void> | void
}

const KIND_LABELS: Record<AttachmentDraft['kind'], string> = {
  file: '文件',
  image: '图片',
  link: '链接',
}

const SUGGESTIONS = [
  '你好，介绍一下你自己',
  '帮我梳理这个项目的结构',
  '给我一个今天的工作计划',
  '解释一下这段报错',
]

const PROVIDER_KIND_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  deepseek: 'DeepSeek',
  custom: 'OpenAI 兼容',
}

function modelLabel(kind: string | null, model: string | null): string {
  if (kind === null && model === null) return '默认模型'
  const provider = kind === null ? '默认供应商' : (PROVIDER_KIND_LABELS[kind] ?? kind)
  return model === null ? provider : `${provider} · ${model}`
}

const LAST_SESSION_KEY = 'colax.hola.active-session.v1'

function readLastSessionId(): string | null {
  try {
    return localStorage.getItem(LAST_SESSION_KEY)
  } catch {
    return null
  }
}

function rememberSessionId(id: string | null): void {
  try {
    if (id === null) localStorage.removeItem(LAST_SESSION_KEY)
    else localStorage.setItem(LAST_SESSION_KEY, id)
  } catch {
    // 存储不可用时不阻断会话切换。
  }
}

const AI_PRODUCTS = [
  { name: '桌面 AI 助手', description: '在桌面端随时唤起，读取当前窗口与文件上下文。' },
  { name: 'AI 网络助手', description: '浏览网页时解释页面、提炼要点并生成操作建议。' },
  { name: 'AI 搜索', description: '聚合多来源检索并给出带引用的答案。' },
]

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('已复制')
  } catch {
    toast.error('复制失败，请手动选择文本')
  }
}

function isManagedWorkspace(path: string | null): boolean {
  return path !== null && path.includes('/.dsh/workspaces/')
}

function prettyJson(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function timeLabel(value: string): string {
  const date = new Date(value)
  const today = new Date()
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  return date.toLocaleString('zh-CN', {
    ...(sameDay ? {} : { month: '2-digit', day: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Hola 首页工作台：左侧会话/功能管理，中间对话，右侧属性。
 * 负责会话切换、流式回复、批量删除与设置抽屉的编排。
 */
export function Sessions(props: {
  auth: AuthState
  account: MeResponse | null
  booting: boolean
  busy: boolean
  error: string | null
  preferences: Preferences
  onDismissError(): void
  onPreferencesChange(next: Preferences): void
  onSignOut(): void
}): ReactElement {
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [view, setView] = useState<SessionView>(() => readSessionView())
  const [collapsed, setCollapsed] = useState(() => readSidebarCollapsed())
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    readSessionIdFromSearch(window.location.search),
  )
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [pendingChat, setPendingChat] = useState<{
    projectId: string | null
    workspaceDir: string | null
  } | null>(null)
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentDraft[]>([])
  const [stopped, setStopped] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(() => new Set())
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(() => new Set())
  const [projectRename, setProjectRename] = useState<{ id: string; value: string } | null>(null)
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [activity, setActivity] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(() => new Set())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account')
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [projectOpen, setProjectOpen] = useState(false)
  const [aiProductsOpen, setAiProductsOpen] = useState(false)
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const scrollRef = useRef<HTMLDivElement>(null)
  const selectSeq = useRef(0)
  const skipHistoryFor = useRef<string | null>(null)
  const projectsInit = useRef(false)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const listener = (event: MediaQueryListEvent): void => setMobile(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [sessionResult, projectResult, agentResult, providerResult] = await Promise.all([
        api.listSessions(),
        api.listProjects(),
        api.listAgents(),
        api.listProviders(),
      ])
      setSessions(sessionResult.sessions)
      setProjects(projectResult.projects)
      setAgents(agentResult.agents)
      setProviders(providerResult.providers)
      setSelectedId((current) => {
        if (current !== null && sessionResult.sessions.some((item) => item.id === current)) {
          return current
        }
        // 登录过期后回到原会话：上次选中的 id 仍存在时优先恢复。
        const remembered = readLastSessionId()
        if (remembered !== null && sessionResult.sessions.some((item) => item.id === remembered)) {
          return remembered
        }
        return sessionResult.sessions[0]?.id ?? null
      })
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
      setMessages([])
      return
    }
    if (skipHistoryFor.current === selectedId) {
      skipHistoryFor.current = null
      setHistoryLoading(false)
      return
    }
    const token = ++selectSeq.current
    setHistoryLoading(true)
    setError(null)
    Promise.all([api.getSession(selectedId), api.listChatMessages(selectedId)])
      .then(([sessionResult, history]) => {
        if (token !== selectSeq.current) {
          return
        }
        setDetail(sessionResult.session)
        setMessages(history.messages)
      })
      .catch((caught: unknown) => {
        if (token === selectSeq.current) {
          setError(describe(caught))
        }
      })
      .finally(() => {
        if (token === selectSeq.current) {
          setHistoryLoading(false)
        }
      })
  }, [selectedId])

  useEffect(() => {
    const node = scrollRef.current
    if (node !== null) {
      node.scrollTop = node.scrollHeight
    }
  }, [messages, streaming, activity])

  useEffect(() => {
    setChecked((current) => {
      const existing = new Set(sessions.map((item) => item.id))
      const next = new Set([...current].filter((id) => existing.has(id)))
      return next.size === current.size ? current : next
    })
  }, [sessions])

  useEffect(() => {
    // 空项目默认折叠，有会话的分组与未归类会话默认展开。
    if (projectsInit.current || projects.length === 0) {
      return
    }
    projectsInit.current = true
    setCollapsedProjects(
      new Set(
        projects
          .filter((project) => !sessions.some((item) => item.projectId === project.id))
          .map((project) => `project:${project.id}`),
      ),
    )
  }, [projects, sessions])

  const groups = useMemo(() => {
    const term = searchQuery.trim().toLowerCase()
    const filtered =
      term === ''
        ? sessions
        : sessions.filter((item) => {
            const project = projects.find((candidate) => candidate.id === item.projectId)
            return (
              item.title.toLowerCase().includes(term) ||
              (project?.name ?? '').toLowerCase().includes(term)
            )
          })
    return groupSessions(filtered, projects, view)
  }, [sessions, projects, view, searchQuery])
  const selected =
    sessions.find((item) => item.id === selectedId) ??
    (detail !== null && detail.id === selectedId ? detail : null)
  const selectedProject = projects.find((item) => item.id === selected?.projectId) ?? null
  const conversation = useMemo(() => groupConversation(messages), [messages])
  const lastAssistantTextId = (() => {
    for (let index = conversation.length - 1; index >= 0; index -= 1) {
      const entry = conversation[index]
      if (entry?.kind === 'assistant' && entry.turn.texts.length > 0) {
        return entry.turn.texts[entry.turn.texts.length - 1]?.id ?? null
      }
    }
    return null
  })()
  const modelChoices = useMemo(
    () =>
      providers
        .filter((provider) => provider.enabled && provider.model !== null)
        .map((provider) => ({
          id: provider.id,
          label: `${provider.label} · ${provider.model ?? ''}`,
          kind: provider.kind as 'openai' | 'anthropic' | 'deepseek' | 'custom',
          model: provider.model ?? '',
        })),
    [providers],
  )

  const toggleCollapsed = (): void => {
    setCollapsed((current) => {
      const next = !current
      writeSidebarCollapsed(next)
      return next
    })
  }

  const chooseModel = async (kind: string | null, model: string | null): Promise<void> => {
    if (selectedId === null) {
      return
    }
    try {
      await api.updateSession(selectedId, {
        providerKind:
          kind === null ? null : (kind as 'openai' | 'anthropic' | 'deepseek' | 'custom'),
        model,
      })
      await load()
      const result = await api.getSession(selectedId)
      setDetail(result.session)
      toast.success(`已切换为 ${modelLabel(kind, model)}`)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const changeView = (next: SessionView): void => {
    setView(next)
    writeSessionView(next)
  }

  const openSettings = (tab: SettingsTab): void => {
    setSettingsTab(tab)
    setSettingsOpen(true)
    setSidebarOpen(false)
  }

  const newChat = (project?: ProjectItem | null): void => {
    // 草稿不落库：首次发送时才创建会话，避免误点产生空记录。
    setPendingChat({
      projectId: project?.id ?? null,
      workspaceDir: project?.path ?? null,
    })
    setPendingAttachments([])
    setSelectedId(null)
    setDetail(null)
    setMessages([])
    setDraft('')
    setStopped(false)
    setError(null)
    setSidebarOpen(false)
    setConfigOpen(false)
  }

  const applyFrame = (frame: ChatFrame): void => {
    if (frame.type === 'status') {
      setActivity(
        frame.status === 'starting'
          ? '正在启动模型…'
          : frame.status === 'running'
            ? '模型正在回复…'
            : null,
      )
    } else if (frame.type === 'assistant') {
      setMessages((current) => [
        ...current,
        {
          id: -Date.now() - Math.random(),
          role: 'assistant',
          text: frame.text,
          createdAt: new Date().toISOString(),
        },
      ])
    } else if (frame.type === 'reasoning') {
      setMessages((current) => [
        ...current,
        {
          id: -Date.now() - Math.random(),
          role: 'reasoning',
          text: frame.text,
          createdAt: new Date().toISOString(),
        },
      ])
    } else if (frame.type === 'tool-call') {
      setMessages((current) => [
        ...current,
        {
          id: -Date.now() - Math.random(),
          role: 'tool',
          text: frame.name,
          createdAt: new Date().toISOString(),
          tool: {
            callId: frame.callId,
            name: frame.name,
            arguments: frame.arguments,
            status: 'running',
          },
        },
      ])
      setActivity(`正在调用工具 ${frame.name}…`)
    } else if (frame.type === 'tool-result') {
      setMessages((current) =>
        current.map((item) =>
          item.role === 'tool' && item.tool?.callId === frame.callId
            ? {
                ...item,
                tool: {
                  ...item.tool,
                  output: frame.output,
                  isError: frame.isError,
                  status: frame.isError ? 'error' : 'done',
                },
              }
            : item,
        ),
      )
    } else if (frame.type === 'stopped') {
      setStopped(true)
      setStreaming(false)
      setActivity(null)
      setMessages((current) => [
        ...current,
        {
          id: -Date.now() - Math.random(),
          role: 'stopped',
          text: '已停止生成',
          createdAt: new Date().toISOString(),
        },
      ])
    } else if (frame.type === 'error') {
      setError(frame.message)
      setStreaming(false)
      setActivity(null)
    } else if (frame.type === 'done') {
      setStreaming(false)
      setActivity(null)
    }
  }

  const send = async (textOverride?: string): Promise<void> => {
    const text = (textOverride ?? draft).trim()
    if (text === '' || streaming) {
      return
    }
    const draftTarget = pendingChat ?? { projectId: null, workspaceDir: null }
    setDraft('')
    setError(null)
    setStopped(false)
    setStreaming(true)
    setActivity('正在启动模型…')
    setMessages((current) => [
      ...current,
      { id: -Date.now(), role: 'user', text, createdAt: new Date().toISOString() },
    ])

    let sessionId = selectedId
    try {
      if (sessionId === null) {
        const result = await api.createSession({
          title: '新对话',
          projectId: draftTarget.projectId,
          workspaceDir: draftTarget.workspaceDir,
          attachments: pendingAttachments.map((item) => ({
            name: item.name,
            path: item.path,
            kind: item.kind,
          })),
        })
        sessionId = result.session.id
        skipHistoryFor.current = sessionId
        // 先插入本地会话，避免等待 load 才从欢迎页切换到对话。
        setSessions((current) => [
          result.session,
          ...current.filter((item) => item.id !== result.session.id),
        ])
        setPendingChat(null)
        setPendingAttachments([])
        setSelectedId(sessionId)
        setDetail(result.session)
        setActivity('正在启动模型…')
      } else if (sessionId !== null && pendingAttachments.length > 0) {
        const existing = (detail?.attachments ?? []).map((item) => ({
          name: item.name,
          path: item.path,
          kind: item.kind,
        }))
        await api.updateSession(sessionId, {
          attachments: [...existing, ...pendingAttachments],
        })
        setPendingAttachments([])
      }

      if (sessionId === null) {
        throw new Error('会话尚未创建')
      }
      await api.streamChatMessage(sessionId, text, applyFrame)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setStreaming(false)
      setActivity(null)
      void load()
      if (sessionId !== null) {
        void api
          .getSession(sessionId)
          .then((result) => setDetail(result.session))
          .catch(() => undefined)
      }
    }
  }

  const stopGeneration = async (): Promise<void> => {
    if (!streaming || selectedId === null) {
      return
    }
    setActivity('正在停止…')
    try {
      await api.stopChat(selectedId)
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const regenerate = async (): Promise<void> => {
    if (selectedId === null || streaming) {
      return
    }
    setMessages((current) => {
      const next = [...current]
      // 去掉最后一条用户消息之后的 AI 回复与停止标记，再重新生成。
      while (next.length > 0 && next[next.length - 1]?.role !== 'user') {
        next.pop()
      }
      return next
    })
    setStopped(false)
    setError(null)
    setStreaming(true)
    setActivity('正在重新生成…')
    try {
      await api.regenerateChatMessage(selectedId, applyFrame)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setStreaming(false)
      setActivity(null)
      void load()
    }
  }

  const openRename = (id?: string): void => {
    const targetId = id ?? selected?.id ?? null
    if (targetId === null) {
      return
    }
    const target = sessions.find((item) => item.id === targetId) ?? selected
    setRenameId(targetId)
    setRenameValue(target?.title ?? '')
    setRenameOpen(true)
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
      await load()
      toast.success('标题已更新')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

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

  const saveProjectRename = async (): Promise<void> => {
    if (projectRename === null) {
      return
    }
    const name = projectRename.value.trim()
    if (name === '') {
      toast.error('项目名称不能为空')
      return
    }
    try {
      await api.updateProject(projectRename.id, { name })
      setProjectRename(null)
      await load()
      toast.success('项目已重命名')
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
      await load()
      toast.success('项目已更新')
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const confirmDeleteProject = (project: ProjectItem): void => {
    setConfirm({
      title: `删除项目「${project.name}」？`,
      description: '项目下的会话会保留并移到未归类，项目本身不可恢复。',
      confirmText: '删除',
      onConfirm: async () => {
        try {
          await api.deleteProject(project.id)
          setCollapsedProjects((current) => {
            const next = new Set(current)
            next.delete(`project:${project.id}`)
            return next
          })
          await load()
          toast.success('项目已删除')
        } catch (caught) {
          toast.error(describe(caught))
        } finally {
          setConfirm(null)
        }
      },
    })
  }

  const addFiles = (files: FileList | null): void => {
    if (files === null || files.length === 0) {
      return
    }
    const next = Array.from(files).map((file) => ({
      name: file.name,
      // 浏览器不暴露本地绝对路径；这里只登记文件名，明确是索引而非上传。
      path: file.name,
      kind: (file.type.startsWith('image/') ? 'image' : 'file') as AttachmentDraft['kind'],
    }))
    setPendingAttachments((current) => [...current, ...next])
  }

  const createProject = async (values: ProjectValues): Promise<void> => {
    try {
      await api.createProject({
        name: values.name,
        path: values.path,
        description: values.description,
      })
      setProjectOpen(false)
      changeView('project')
      await load()
      toast.success('项目已创建')
    } catch (caught) {
      toast.error(describe(caught))
    }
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
          if (selectedId !== null && ids.includes(selectedId)) {
            setSelectedId(null)
          }
          setChecked(new Set())
          setSelectMode(false)
          await load()
          setDetail(null)
          toast.success('会话已删除')
        } catch (caught) {
          toast.error(describe(caught))
        } finally {
          setConfirm(null)
        }
      },
    })
  }

  const toggleArchive = async (): Promise<void> => {
    if (selected === null) {
      return
    }
    try {
      const next = selected.status === 'active' ? 'archived' : 'active'
      await api.updateSession(selected.id, { status: next })
      toast.success(next === 'archived' ? '已归档' : '已恢复')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    }
  }

  const copyId = async (): Promise<void> => {
    if (selected === null) {
      return
    }
    try {
      await navigator.clipboard.writeText(selected.id)
      toast.success('会话 ID 已复制')
    } catch {
      toast.error('复制失败，请手动选择文本')
    }
  }

  const copyLink = async (): Promise<void> => {
    if (selected === null) {
      return
    }
    try {
      await navigator.clipboard.writeText(sessionUrl(window.location.href, selected.id))
      toast.success('会话链接已复制')
    } catch {
      toast.error('复制失败，请手动选择文本')
    }
  }

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Escape' && streaming) {
      event.preventDefault()
      void stopGeneration()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  }

  const pickSession = (id: string): void => {
    if (selectMode) {
      toggleCheck(id)
      return
    }
    setSelectedId(id)
    setPendingChat(null)
    setPendingAttachments([])
    setDraft('')
    setStopped(false)
    setSidebarOpen(false)
  }

  const sidebar = (
    <Sidebar
      accountName={props.account?.user.displayName ?? 'Hola 用户'}
      email={props.auth.email}
      sessions={sessions}
      groups={groups}
      projects={projects}
      query={searchQuery}
      onQueryChange={setSearchQuery}
      collapsed={!mobile && collapsed}
      showCollapse={!mobile}
      view={view}
      selectedId={selectedId}
      loading={loading}
      selectMode={selectMode}
      checked={checked}
      viewMenuOpen={viewMenuOpen}
      onViewMenuOpen={setViewMenuOpen}
      onViewChange={changeView}
      onNewChat={() => void newChat()}
      onToggleCollapse={toggleCollapsed}
      onSelect={pickSession}
      onCheck={toggleCheck}
      onToggleSelectMode={() => {
        setSelectMode((current) => !current)
        setChecked(new Set())
        setViewMenuOpen(false)
      }}
      onSelectAll={() =>
        setChecked((current) =>
          current.size === sessions.length ? new Set() : new Set(sessions.map((item) => item.id)),
        )
      }
      onNewChatInProject={(projectId) => {
        const project = projects.find((item) => item.id === projectId)
        if (project !== undefined) {
          void newChat(project)
        }
      }}
      onDeleteChecked={() => confirmDelete([...checked])}
      onDeleteSession={(id) => confirmDelete([id])}
      onRenameSession={(id) => openRename(id)}
      onRenameProject={(project) => setProjectRename({ id: project.id, value: project.name })}
      onEditProject={(project) => setEditingProject(project)}
      onDeleteProject={(project) => confirmDeleteProject(project)}
      collapsedProjects={collapsedProjects}
      onToggleProject={toggleProjectCollapsed}
      expandedSessions={expandedSessions}
      onToggleSessionExpanded={toggleSessionExpanded}
      onCreateProject={() => {
        setViewMenuOpen(false)
        setProjectOpen(true)
      }}
      onOpenAiProducts={() => {
        setAiProductsOpen(true)
        setSidebarOpen(false)
      }}
      onOpenSettings={() => openSettings('account')}
      onOpenAccount={() => openSettings('account')}
      onRefresh={() => void load()}
    />
  )

  const inspector = (
    <Inspector
      session={selected}
      detail={detail}
      projects={projects}
      agents={agents}
      onConfig={() => setConfigOpen(true)}
      onArchive={() => void toggleArchive()}
      onDelete={() => selected !== null && confirmDelete([selected.id])}
      onCopy={() => void copyId()}
      onNewChat={() => void newChat()}
    />
  )

  const composer = (
    <div
      className="w-full"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        addFiles(event.dataTransfer.files)
      }}
    >
      <div className={cn(styles.composer, 'px-3 pb-2 pt-2.5')}>
        {pendingAttachments.length > 0 && (
          <div className="mb-2 px-1">
            <div className="flex flex-wrap gap-1.5">
              {pendingAttachments.map((item, index) => (
                <span
                  key={`${item.name}-${index}`}
                  className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <Paperclip className="size-3 text-muted-foreground" />
                  <span className="max-w-40 truncate">{item.name}</span>
                  <button
                    type="button"
                    aria-label={`移除附件 ${item.name}`}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={() =>
                      setPendingAttachments((current) => current.filter((_, i) => i !== index))
                    }
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              仅索引，尚未进入上下文；发送后可在会话配置中查看。
            </p>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            addFiles(event.target.files)
            event.target.value = ''
          }}
        />

        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onComposerKey}
          placeholder="给 Hola 发消息…"
          rows={1}
          disabled={streaming}
          aria-label="消息输入框"
          className="min-h-[52px] max-h-52 resize-none border-0 bg-transparent px-1 py-2 text-[15px] leading-6 shadow-none placeholder:text-muted-foreground/80 focus-visible:ring-0 focus-visible:ring-offset-0 disabled:cursor-not-allowed"
        />

        <div className="flex items-center gap-1 px-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 rounded-full text-muted-foreground"
                aria-label="添加附件"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>添加附件（仅索引，不上传）</TooltipContent>
          </Tooltip>

          {selected === null ? (
            <span className="flex h-8 items-center gap-1.5 rounded-full px-2 text-[12px] text-muted-foreground">
              <Cpu className="size-3.5" />
              默认模型
            </span>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 rounded-full px-2.5 text-[12px] font-normal text-muted-foreground hover:text-foreground"
                >
                  <Cpu className="size-3.5" />
                  {modelLabel(selected.providerKind, selected.model)}
                  <ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                <DropdownMenuItem onSelect={() => void chooseModel(null, null)}>
                  <Check
                    className={cn(
                      'size-3.5',
                      selected.providerKind === null && selected.model === null
                        ? 'opacity-100'
                        : 'opacity-0',
                    )}
                  />
                  默认模型
                </DropdownMenuItem>
                {modelChoices.map((choice) => (
                  <DropdownMenuItem
                    key={choice.id}
                    onSelect={() => void chooseModel(choice.kind, choice.model)}
                  >
                    <Check
                      className={cn(
                        'size-3.5',
                        selected.providerKind === choice.kind && selected.model === choice.model
                          ? 'opacity-100'
                          : 'opacity-0',
                      )}
                    />
                    {choice.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-[10px] text-muted-foreground sm:inline">
              Enter 发送 · Shift+Enter 换行
            </span>
            {streaming ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="size-8 shrink-0 rounded-full"
                    aria-label="停止生成"
                    onClick={() => void stopGeneration()}
                  >
                    <Square className="size-3.5 fill-current" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>停止生成（Esc）</TooltipContent>
              </Tooltip>
            ) : (
              <Button
                size="icon"
                className="size-8 shrink-0 rounded-full shadow-none disabled:bg-secondary disabled:text-muted-foreground"
                aria-label="发送"
                disabled={draft.trim() === ''}
                onClick={() => void send()}
              >
                <ArrowUp className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {(streaming || stopped) && (
        <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          {streaming ? (
            <>
              <Spinner className="size-3" />
              {activity ?? '正在回复…'}
            </>
          ) : (
            <>已停止生成</>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      {mobile ? (
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent
            side="left"
            title="会话"
            className="w-[280px] sm:max-w-[280px]"
            bodyClassName="p-0"
          >
            {sidebar}
          </SheetContent>
        </Sheet>
      ) : (
        <aside
          className={cn(
            'flex shrink-0 border-r border-border/70 bg-[var(--hola-sider)] transition-[width] duration-200',
            collapsed ? 'w-16' : 'w-[272px]',
          )}
        >
          {sidebar}
        </aside>
      )}

      <main className="flex min-w-0 flex-1 flex-col bg-background">
        <header className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {mobile && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="打开会话列表"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu />
              </Button>
            )}
            <div className="min-w-0">
              <button
                type="button"
                className="group flex max-w-full items-center gap-1.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onDoubleClick={() => openRename()}
                onClick={() => {
                  if (selected === null) return
                  openRename()
                }}
                title={selected === null ? undefined : '双击重命名'}
              >
                <span className="truncate text-[14px] font-semibold leading-5 tracking-[-0.01em]">
                  {selected?.title ?? '新对话'}
                </span>
                {selected !== null && (
                  <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                )}
              </button>
              <div className="truncate text-[11px] text-muted-foreground">
                {selected === null
                  ? pendingChat === null
                    ? '选择左侧历史，或直接输入开始新对话'
                    : '发送第一条消息后创建会话'
                  : `${selectedProject?.name ?? '默认目录'} · ${modelLabel(selected.providerKind, selected.model)}`}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span
              className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex"
              title={props.booting ? '正在连接服务' : '已连接到服务'}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  props.booting ? 'bg-amber-500' : 'bg-emerald-500',
                )}
              />
            </span>
            {selected !== null && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="会话配置"
                    onClick={() => setConfigOpen(true)}
                  >
                    <Settings />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>会话配置</TooltipContent>
              </Tooltip>
            )}
            {selected !== null && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground"
                    aria-label="会话属性"
                    onClick={() => setInspectorOpen(true)}
                  >
                    <PanelRight />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>会话属性</TooltipContent>
              </Tooltip>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="更多操作">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {selected !== null && (
                  <DropdownMenuItem onSelect={() => openRename()}>
                    <Pencil />
                    重命名
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => openSettings('account')}>
                  <Settings />
                  设置
                </DropdownMenuItem>
                {selected !== null && (
                  <>
                    <DropdownMenuItem onSelect={() => void toggleArchive()}>
                      {selected.status === 'active' ? <Archive /> : <RotateCcw />}
                      {selected.status === 'active' ? '归档会话' : '恢复会话'}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void copyId()}>
                      <Copy />
                      复制会话 ID
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void copyLink()}>
                      <Link2 />
                      复制会话链接
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => confirmDelete([selected.id])}
                    >
                      <Trash2 />
                      删除会话
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {(error ?? props.error) !== null && (
          <div className="px-4 pt-3">
            <Alert
              variant="destructive"
              onClose={() => {
                setError(null)
                props.onDismissError()
              }}
            >
              {error ?? props.error}
            </Alert>
          </div>
        )}

        {selected === null ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-10">
            <div className={cn(styles.fadeIn, 'w-full max-w-[720px]')}>
              <div className="mb-10 text-center">
                <span className="mx-auto mb-5 grid size-11 place-items-center rounded-2xl bg-foreground text-[15px] font-semibold text-background shadow-sm">
                  H
                </span>
                <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.04em] sm:text-[32px]">
                  今天想推进什么？
                </h1>
                <p className="mx-auto mt-2.5 max-w-[520px] text-balance text-[14px] leading-6 text-muted-foreground">
                  描述任务、贴一段代码，或从左侧项目继续。第一条消息发送后才会创建会话。
                </p>
              </div>
              {composer}
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={cn(
                      styles.suggestion,
                      'group flex items-center justify-between gap-3 px-4 py-3 text-left text-[13px] text-foreground',
                    )}
                    onClick={() => setDraft(item)}
                  >
                    <span className="truncate">{item}</span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              {historyLoading && messages.length === 0 ? (
                <div className="flex justify-center py-16">
                  <Spinner className="size-5 text-muted-foreground" />
                </div>
              ) : messages.length === 0 ? (
                <div className={cn(styles.fadeIn, 'mx-auto mt-[10vh] max-w-lg text-center')}>
                  <span className="mx-auto grid size-10 place-items-center rounded-2xl bg-foreground text-[13px] font-semibold text-background">
                    H
                  </span>
                  <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.02em]">
                    开始和 {selected?.title ?? '新对话'} 对话
                  </h2>
                  <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
                    消息由 DeepSeek Harness 运行时生成，目录使用会话配置的工作区。
                  </p>
                  <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                    {SUGGESTIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={cn(
                          styles.suggestion,
                          'group flex items-center justify-between gap-3 px-4 py-3 text-[13px]',
                        )}
                        onClick={() => setDraft(item)}
                      >
                        <span className="truncate">{item}</span>
                        <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto flex w-full max-w-[760px] flex-col gap-7 py-4">
                  {conversation.map((entry) => {
                    if (entry.kind === 'user') {
                      const item = entry.message
                      return (
                        <div
                          key={item.id}
                          className={cn(styles.fadeIn, 'group flex flex-col items-end')}
                        >
                          <div className="flex w-full justify-end">
                            <div
                              className={cn(
                                styles.message,
                                'max-w-[min(100%,680px)] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-secondary px-4 py-2.5 text-foreground',
                              )}
                            >
                              {item.text}
                            </div>
                          </div>
                          <div className="mt-1.5 flex items-center gap-1 pr-1 text-[10px] text-muted-foreground transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                            <span>{timeLabel(item.createdAt)}</span>
                          </div>
                        </div>
                      )
                    }
                    if (entry.kind === 'notice') {
                      return (
                        <div
                          key={entry.message.id}
                          className="flex items-center justify-center gap-1.5 py-1 text-[11px] text-muted-foreground"
                        >
                          <Square className="size-3" />
                          {entry.message.text || '已停止生成'}
                        </div>
                      )
                    }
                    const turn = entry.turn
                    const conclusion = turnText(turn)
                    const lastTextId = turn.texts[turn.texts.length - 1]?.id ?? null
                    return (
                      <div
                        key={turn.key}
                        className={cn(styles.fadeIn, 'group flex flex-col items-start')}
                      >
                        <div className="flex w-full justify-start gap-3">
                          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-foreground text-[10px] font-semibold text-background">
                            H
                          </span>
                          <div className="min-w-0 max-w-[min(100%,680px)] flex-1">
                            {turn.reasoning.length > 0 && (
                              <details className="mb-2">
                                <summary className="cursor-pointer select-none text-[12px] text-muted-foreground hover:text-foreground">
                                  思考过程
                                </summary>
                                {turn.reasoning.map((reason) => (
                                  <Markdown
                                    key={reason.id}
                                    className="mt-2 border-l border-border pl-3 text-[13px] text-muted-foreground"
                                  >
                                    {reason.text}
                                  </Markdown>
                                ))}
                              </details>
                            )}
                            {turn.tools.map((toolMessage) => {
                              const tool = toolMessage.tool
                              const status = tool?.status ?? 'running'
                              return (
                                <div
                                  key={toolMessage.id}
                                  className="mb-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5"
                                >
                                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                                    <Wrench className="size-3.5 text-muted-foreground" />
                                    <span className="font-medium">
                                      {tool?.name ?? toolMessage.text}
                                    </span>
                                    <Badge
                                      variant={
                                        status === 'running'
                                          ? 'outline'
                                          : status === 'done'
                                            ? 'success'
                                            : 'destructive'
                                      }
                                    >
                                      {status === 'running'
                                        ? '运行中'
                                        : status === 'done'
                                          ? '已完成'
                                          : '失败'}
                                    </Badge>
                                  </div>
                                  {(tool?.arguments !== undefined ||
                                    tool?.output !== undefined) && (
                                    <details className="mt-1.5">
                                      <summary className="cursor-pointer select-none text-[11px] text-muted-foreground hover:text-foreground">
                                        参数与结果
                                      </summary>
                                      {tool?.arguments !== undefined && tool.arguments !== '' && (
                                        <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-background/70 p-2.5 font-mono text-[11px] leading-5">
                                          {prettyJson(tool.arguments)}
                                        </pre>
                                      )}
                                      {tool?.output !== undefined && tool.output !== '' && (
                                        <pre
                                          className={cn(
                                            'mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg p-2.5 font-mono text-[11px] leading-5',
                                            tool.isError
                                              ? 'bg-destructive/10 text-destructive'
                                              : 'bg-background/70',
                                          )}
                                        >
                                          {tool.output}
                                        </pre>
                                      )}
                                    </details>
                                  )}
                                </div>
                              )
                            })}
                            {conclusion !== '' && (
                              <div className={cn(styles.message, 'break-words text-foreground')}>
                                <Markdown>{conclusion}</Markdown>
                              </div>
                            )}
                            {turn.stopped !== null && (
                              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                <Square className="size-3" />
                                {turn.stopped.text || '已停止生成'}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1 pl-9 text-[10px] text-muted-foreground transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                          <span>{timeLabel(turn.createdAt)}</span>
                          {conclusion !== '' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-5 gap-1 px-1 text-[10px] font-normal text-muted-foreground hover:text-foreground"
                              aria-label="复制 AI 消息"
                              onClick={() => void copyText(conclusion)}
                            >
                              <Copy className="size-3" />
                              复制
                            </Button>
                          )}
                          {lastTextId !== null &&
                            lastTextId === lastAssistantTextId &&
                            !streaming && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-5 gap-1 px-1 text-[10px] font-normal text-muted-foreground hover:text-foreground"
                                aria-label="重新生成"
                                onClick={() => void regenerate()}
                              >
                                <RefreshCw className="size-3" />
                                重新生成
                              </Button>
                            )}
                        </div>
                      </div>
                    )
                  })}
                  {streaming && (
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-foreground text-[10px] font-semibold text-background">
                        H
                      </span>
                      <div className="flex items-center gap-2 pt-0.5 text-[12px] text-muted-foreground">
                        <Spinner className="size-3.5" />
                        {activity ?? '正在思考…'}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <footer className="px-3 pb-3 pt-1 sm:px-6 sm:pb-4">
              <div className="mx-auto w-full max-w-[760px]">{composer}</div>
            </footer>
          </>
        )}
      </main>

      <Sheet open={inspectorOpen} onOpenChange={setInspectorOpen}>
        <SheetContent
          side="right"
          title="会话属性"
          className="w-[340px] sm:max-w-[340px]"
          bodyClassName="p-0"
        >
          {inspector}
        </SheetContent>
      </Sheet>

      <Dialog
        open={renameOpen}
        onOpenChange={(open) => {
          if (!open) setRenameId(null)
          setRenameOpen(open)
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>重命名会话</DialogTitle>
            <DialogDescription>标题会显示在历史列表和会话顶部。</DialogDescription>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void saveRename()
              }
            }}
            maxLength={255}
            aria-label="会话标题"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void saveRename()}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProjectDialog
        open={projectOpen}
        onOpenChange={setProjectOpen}
        onSubmit={(values) => void createProject(values)}
      />

      <ProjectDialog
        open={editingProject !== null}
        initial={editingProject}
        onOpenChange={(open) => {
          if (!open) setEditingProject(null)
        }}
        onSubmit={(values) => void saveProjectEdit(values)}
      />

      <Dialog
        open={projectRename !== null}
        onOpenChange={(open) => {
          if (!open) setProjectRename(null)
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>重命名项目</DialogTitle>
            <DialogDescription>名称会显示在项目分组与会话属性中。</DialogDescription>
          </DialogHeader>
          <Input
            value={projectRename?.value ?? ''}
            onChange={(event) =>
              setProjectRename((current) =>
                current === null ? current : { ...current, value: event.target.value },
              )
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void saveProjectRename()
              }
            }}
            maxLength={128}
            aria-label="项目名称"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setProjectRename(null)}>
              取消
            </Button>
            <Button onClick={() => void saveProjectRename()}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AiProductsDialog open={aiProductsOpen} onOpenChange={setAiProductsOpen} />

      <SettingsDrawer
        open={settingsOpen}
        tab={settingsTab}
        account={props.account?.user ?? null}
        email={props.auth.email}
        preferences={props.preferences}
        onTabChange={setSettingsTab}
        onClose={() => setSettingsOpen(false)}
        onPreferencesChange={props.onPreferencesChange}
        onOpenAssets={() => {
          setSettingsOpen(false)
          setAssetsOpen(true)
        }}
        onSignOut={() => {
          setSettingsOpen(false)
          props.onSignOut()
        }}
      />

      <Sheet open={assetsOpen} onOpenChange={setAssetsOpen}>
        <SheetContent side="right" title="扩展管理" className="w-[min(1100px,100vw)] sm:max-w-none">
          <Suspense fallback={<Spinner className="mx-auto mt-20 size-6" />}>
            {assetsOpen && <Assets />}
          </Suspense>
        </SheetContent>
      </Sheet>

      <SessionConfigDialog
        open={configOpen}
        detail={detail}
        projects={projects}
        agents={agents}
        onOpenChange={setConfigOpen}
        onSaved={(session) => {
          setDetail(session)
          void load()
        }}
      />

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ''}
        description={confirm?.description}
        confirmText={confirm?.confirmText}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        onConfirm={() => void confirm?.onConfirm()}
      />
    </div>
  )
}

const SESSION_PAGE_SIZE = 5

/** 会话行：标题不加粗；右侧「更多」里放重命名与删除。 */
function SessionRow(props: {
  item: GroupableSession
  selected: boolean
  selectMode: boolean
  checked: boolean
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onRename(id: string): void
  onDelete(id: string): void
}): ReactElement {
  return (
    <div
      className={cn(
        'group flex items-center gap-1 rounded-lg transition-colors hover:bg-accent',
        props.selected && 'bg-accent',
      )}
    >
      {props.selectMode && (
        <Checkbox
          className="ml-2"
          checked={props.checked}
          onCheckedChange={(value) => props.onCheck(props.item.id, value === true)}
          aria-label={`选择 ${props.item.title}`}
        />
      )}
      <button
        type="button"
        className="flex min-w-0 flex-1 items-baseline justify-between gap-2 px-2.5 py-2 text-left"
        onClick={() => props.onSelect(props.item.id)}
        title={props.item.title}
      >
        <span className="truncate text-[13px] font-normal">{props.item.title}</span>
        <span className="shrink-0 text-[10px] text-muted-foreground">
          {timeLabel(props.item.updatedAt)}
        </span>
      </button>
      {!props.selectMode && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="mr-1 size-7 shrink-0 text-muted-foreground opacity-100 hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
              aria-label={`更多操作 ${props.item.title}`}
            >
              <MoreHorizontal className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => props.onRename(props.item.id)}>
              <Pencil />
              重命名
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onSelect={() => props.onDelete(props.item.id)}
            >
              <Trash2 />
              删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

/** 项目分组：可折叠，长列表默认只展示前 5 个并支持展开全部。 */
function ProjectGroup(props: {
  groupKey: string
  label: string
  path: string | null
  sessions: GroupableSession[]
  collapsed: boolean
  showAll: boolean
  selectedId: string | null
  selectMode: boolean
  checked: Set<string>
  project?: ProjectItem
  onToggle(): void
  onToggleShowAll(): void
  onNewChat(): void
  onRenameProject(): void
  onEditProject(): void
  onDeleteProject(): void
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onRenameSession(id: string): void
  onDeleteSession(id: string): void
}): ReactElement {
  const visible = props.showAll ? props.sessions : props.sessions.slice(0, SESSION_PAGE_SIZE)
  return (
    <div className="mb-1.5">
      <div className="flex items-center gap-0.5 px-1 py-0.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-accent"
              onClick={props.onToggle}
              aria-expanded={!props.collapsed}
              title={props.path ?? undefined}
            >
              <Folder className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate text-[13px] font-normal">{props.label}</span>
              <ChevronDown
                className={cn(
                  'size-3.5 shrink-0 text-muted-foreground transition-transform',
                  props.collapsed && '-rotate-90',
                )}
              />
            </button>
          </TooltipTrigger>
          <TooltipContent>{props.path ?? props.label}</TooltipContent>
        </Tooltip>
        {props.project !== undefined && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 text-muted-foreground"
                aria-label={`更多操作 ${props.label}`}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={props.onNewChat}>
                <Plus />
                在该项目中新建对话
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={props.onRenameProject}>
                <Pencil />
                重命名
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={props.onEditProject}>
                <Settings />
                编辑项目属性
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={props.onDeleteProject}
              >
                <Trash2 />
                删除项目
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {!props.collapsed && (
        <div className="pl-5">
          {visible.map((item) => (
            <SessionRow
              key={item.id}
              item={item}
              selected={item.id === props.selectedId}
              selectMode={props.selectMode}
              checked={props.checked.has(item.id)}
              onSelect={props.onSelect}
              onCheck={props.onCheck}
              onRename={props.onRenameSession}
              onDelete={props.onDeleteSession}
            />
          ))}
          {props.sessions.length === 0 && (
            <div className="px-2.5 py-1.5 text-[12px] text-muted-foreground">暂无会话</div>
          )}
          {props.sessions.length > SESSION_PAGE_SIZE && (
            <button
              type="button"
              className="w-full px-2.5 py-1.5 text-left text-[12px] text-muted-foreground transition-colors hover:text-foreground"
              onClick={props.onToggleShowAll}
            >
              {props.showAll ? '收起' : '展示更多'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Sidebar(props: {
  accountName: string
  email: string
  sessions: SessionItem[]
  groups: ReturnType<typeof groupSessions>
  projects: ProjectItem[]
  query: string
  onQueryChange(value: string): void
  collapsed: boolean
  showCollapse: boolean
  view: SessionView
  selectedId: string | null
  loading: boolean
  selectMode: boolean
  checked: Set<string>
  viewMenuOpen: boolean
  onViewMenuOpen(open: boolean): void
  onViewChange(view: SessionView): void
  onNewChat(): void
  onToggleCollapse(): void
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onToggleSelectMode(): void
  onSelectAll(): void
  onNewChatInProject(projectId: string): void
  onDeleteChecked(): void
  onDeleteSession(id: string): void
  onRenameSession(id: string): void
  onRenameProject(project: ProjectItem): void
  onEditProject(project: ProjectItem): void
  onDeleteProject(project: ProjectItem): void
  collapsedProjects: Set<string>
  onToggleProject(key: string): void
  expandedSessions: Set<string>
  onToggleSessionExpanded(key: string): void
  onCreateProject(): void
  onOpenAiProducts(): void
  onOpenSettings(): void
  onOpenAccount(): void
  onRefresh(): void
}): ReactElement {
  if (props.collapsed) {
    return (
      <div className="flex h-full w-full flex-col items-center gap-1 p-2">
        <span className="mb-1 grid size-8 place-items-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 text-sm font-bold text-white">
          H
        </span>
        {props.showCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="展开侧边栏"
                onClick={props.onToggleCollapse}
              >
                <PanelLeftOpen />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">展开侧边栏</TooltipContent>
          </Tooltip>
        )}
        <Separator className="my-1" />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon" className="size-9" aria-label="新对话" onClick={props.onNewChat}>
              <Plus />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">新对话</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="AI 产品"
              onClick={props.onOpenAiProducts}
            >
              <Bot />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">AI 产品（敬请期待）</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative size-9"
              aria-label="展开会话列表"
              onClick={props.onToggleCollapse}
            >
              <MessageSquare />
              {props.sessions.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
                  {props.sessions.length}
                </span>
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">会话</TooltipContent>
        </Tooltip>
        <div className="mt-auto flex flex-col items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="rounded-full transition-opacity hover:opacity-80"
                aria-label="账户与设置"
                onClick={props.onOpenAccount}
              >
                <Avatar className="size-8">
                  <AvatarFallback>
                    <User className="size-4" />
                  </AvatarFallback>
                </Avatar>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{props.accountName}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="设置"
                onClick={props.onOpenSettings}
              >
                <Settings />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">设置</TooltipContent>
          </Tooltip>
        </div>
      </div>
    )
  }

  const hasVisibleSessions = props.groups.some((group) => group.sessions.length > 0)

  return (
    <div className="flex h-full w-full flex-col p-3">
      <div className="flex items-center gap-2 px-2 pb-4 pt-1">
        <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-foreground text-[15px] font-semibold tracking-[-0.02em] text-background">
          H
        </span>
        <Brand className="text-[17px] font-semibold tracking-[-0.03em]" />
        <span className="rounded-full border border-border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Beta
        </span>
        {props.showCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto size-7 text-muted-foreground"
                aria-label="收起侧边栏"
                onClick={props.onToggleCollapse}
              >
                <PanelLeftClose />
              </Button>
            </TooltipTrigger>
            <TooltipContent>收起侧边栏</TooltipContent>
          </Tooltip>
        )}
      </div>

      <Button
        variant="ghost"
        className="mb-2 h-10 w-full justify-start gap-2 rounded-xl border border-border bg-card px-3 text-[13px] font-medium shadow-none hover:bg-accent"
        onClick={props.onNewChat}
      >
        <Plus className="size-4" />
        新对话
      </Button>

      <button
        type="button"
        className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        onClick={props.onOpenAiProducts}
      >
        <Sparkles className="size-3.5" />
        探索 AI 产品
        <span className="ml-auto text-[10px]">即将上线</span>
      </button>

      <Separator className="my-2" />

      <div className="relative mb-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={props.query}
          onChange={(event) => props.onQueryChange(event.target.value)}
          placeholder="搜索会话"
          aria-label="搜索会话"
          className="h-9 w-full rounded-xl border border-transparent bg-secondary/60 pl-9 pr-3 text-[12px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-border focus:bg-card"
        />
      </div>

      <div className="flex items-center justify-between px-2 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
        <span className="text-[11px] uppercase tracking-[0.08em]">
          会话
          <span className="ml-1.5 font-medium normal-case tracking-normal">
            {props.sessions.length}
          </span>
        </span>
        <div className="flex items-center">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="刷新会话"
                onClick={props.onRefresh}
                disabled={props.loading}
              >
                <RefreshCw className={cn(props.loading && 'animate-spin')} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>刷新</TooltipContent>
          </Tooltip>
          <Popover open={props.viewMenuOpen} onOpenChange={props.onViewMenuOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7" aria-label="会话设置">
                <Settings />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 space-y-2">
              <div className="text-[11px] font-semibold text-muted-foreground">会话展示</div>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {(['flat', 'project'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={cn(
                      'rounded-md px-2 py-1.5 text-xs transition-colors',
                      props.view === value
                        ? 'bg-background font-medium shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                    onClick={() => props.onViewChange(value)}
                  >
                    {value === 'flat' ? '会话平铺' : '项目管理'}
                  </button>
                ))}
              </div>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={props.onCreateProject}
              >
                <FolderPlus />
                新建项目
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start text-destructive hover:text-destructive"
                onClick={props.onToggleSelectMode}
                disabled={props.sessions.length === 0}
              >
                <Trash2 />
                {props.selectMode ? '退出批量管理' : '批量删除会话'}
              </Button>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {!hasVisibleSessions ? (
          <div className="mt-8 px-4 text-center text-sm text-muted-foreground">
            {props.query.trim() === '' ? '还没有会话' : '没有匹配的会话'}
          </div>
        ) : props.view === 'project' ? (
          <>
            <div className="px-2 pb-1 pt-2 text-[13px] font-semibold">项目</div>
            {props.groups
              .filter((group) => group.key !== 'ungrouped')
              .map((group) => (
                <ProjectGroup
                  key={group.key}
                  groupKey={group.key}
                  label={group.label}
                  path={group.path}
                  sessions={group.sessions}
                  collapsed={props.collapsedProjects.has(group.key)}
                  showAll={props.expandedSessions.has(group.key)}
                  selectedId={props.selectedId}
                  selectMode={props.selectMode}
                  checked={props.checked}
                  project={
                    group.projectId === null
                      ? undefined
                      : props.projects.find((item) => item.id === group.projectId)
                  }
                  onToggle={() => props.onToggleProject(group.key)}
                  onToggleShowAll={() => props.onToggleSessionExpanded(group.key)}
                  onNewChat={() =>
                    group.projectId !== null && props.onNewChatInProject(group.projectId)
                  }
                  onRenameProject={() => {
                    const project =
                      group.projectId === null
                        ? undefined
                        : props.projects.find((item) => item.id === group.projectId)
                    if (project !== undefined) props.onRenameProject(project)
                  }}
                  onEditProject={() => {
                    const project =
                      group.projectId === null
                        ? undefined
                        : props.projects.find((item) => item.id === group.projectId)
                    if (project !== undefined) props.onEditProject(project)
                  }}
                  onDeleteProject={() => {
                    const project =
                      group.projectId === null
                        ? undefined
                        : props.projects.find((item) => item.id === group.projectId)
                    if (project !== undefined) props.onDeleteProject(project)
                  }}
                  onSelect={props.onSelect}
                  onCheck={props.onCheck}
                  onRenameSession={props.onRenameSession}
                  onDeleteSession={props.onDeleteSession}
                />
              ))}
            {props.groups.some((group) => group.key === 'ungrouped') && (
              <>
                <button
                  type="button"
                  className="flex w-full items-center gap-1.5 px-2 pb-1 pt-3 text-left text-[13px] font-semibold"
                  onClick={() => props.onToggleProject('ungrouped')}
                  aria-expanded={!props.collapsedProjects.has('ungrouped')}
                >
                  <ChevronDown
                    className={cn(
                      'size-3.5 text-muted-foreground transition-transform',
                      props.collapsedProjects.has('ungrouped') && '-rotate-90',
                    )}
                  />
                  对话
                </button>
                {!props.collapsedProjects.has('ungrouped') &&
                  (() => {
                    const ungrouped = props.groups.find((group) => group.key === 'ungrouped')!
                    const showAll = props.expandedSessions.has('ungrouped')
                    const visible = showAll ? ungrouped.sessions : ungrouped.sessions.slice(0, 5)
                    return (
                      <div className="mb-1.5">
                        {visible.map((item) => (
                          <SessionRow
                            key={item.id}
                            item={item}
                            selected={item.id === props.selectedId}
                            selectMode={props.selectMode}
                            checked={props.checked.has(item.id)}
                            onSelect={props.onSelect}
                            onCheck={props.onCheck}
                            onRename={props.onRenameSession}
                            onDelete={props.onDeleteSession}
                          />
                        ))}
                        {ungrouped.sessions.length > 5 && (
                          <button
                            type="button"
                            className="w-full px-2 py-1.5 text-left text-[12px] text-muted-foreground transition-colors hover:text-foreground"
                            onClick={() => props.onToggleSessionExpanded('ungrouped')}
                          >
                            {showAll ? '收起' : '展示更多'}
                          </button>
                        )}
                      </div>
                    )
                  })()}
              </>
            )}
          </>
        ) : (
          props.groups.map((group) => (
            <div key={group.key} className="mb-1.5">
              {group.sessions.map((item) => (
                <SessionRow
                  key={item.id}
                  item={item}
                  selected={item.id === props.selectedId}
                  selectMode={props.selectMode}
                  checked={props.checked.has(item.id)}
                  onSelect={props.onSelect}
                  onCheck={props.onCheck}
                  onRename={props.onRenameSession}
                  onDelete={props.onDeleteSession}
                />
              ))}
            </div>
          ))
        )}
      </div>

      {props.selectMode && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-muted px-2 py-1.5 text-xs">
          <div className="flex items-center gap-1 text-muted-foreground">
            已选 {props.checked.size} 项
            <Button variant="link" size="sm" className="h-auto p-0" onClick={props.onSelectAll}>
              {props.checked.size === props.sessions.length ? '取消全选' : '全选'}
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={props.onToggleSelectMode}>
              完成
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={props.checked.size === 0}
              onClick={props.onDeleteChecked}
            >
              删除
            </Button>
          </div>
        </div>
      )}

      <Separator />
      <div className="flex items-center gap-1 pt-2">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-accent"
          onClick={props.onOpenAccount}
        >
          <Avatar className="size-8">
            <AvatarFallback>
              <User className="size-4" />
            </AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[13px] font-semibold">{props.accountName}</span>
            <span className="truncate text-[11px] text-muted-foreground">{props.email}</span>
          </span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="设置" onClick={props.onOpenSettings}>
              <Settings />
            </Button>
          </TooltipTrigger>
          <TooltipContent>设置</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

function Inspector(props: {
  session: SessionItem | null
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onConfig(): void
  onArchive(): void
  onDelete(): void
  onCopy(): void
  onNewChat(): void
}): ReactElement {
  if (props.session === null) {
    return (
      <div className="flex h-full flex-col gap-4 p-4">
        <div className="text-xs font-semibold text-muted-foreground">会话属性</div>
        <div className="mt-12 text-center text-sm text-muted-foreground">选择一个会话查看属性</div>
        <Button variant="outline" className="mt-auto" onClick={props.onNewChat}>
          <Plus />
          新对话
        </Button>
      </div>
    )
  }

  const session = props.session
  const project = props.projects.find((item) => item.id === session.projectId)
  const members = (props.detail?.agentIds ?? [])
    .map((id) => props.agents.find((agent) => agent.id === id))
    .filter((agent): agent is AgentItem => agent !== undefined)

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">会话属性</span>
        <Badge variant={session.status === 'active' ? 'success' : 'outline'}>
          {session.status === 'active' ? '进行中' : '已归档'}
        </Badge>
      </div>

      <div>
        <div className="text-[15px] font-semibold leading-snug">{session.title}</div>
        <button
          type="button"
          className="mt-1 flex w-full items-center gap-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground"
          onClick={props.onCopy}
        >
          <Copy className="size-3 shrink-0" />
          <span className="truncate">复制会话 ID</span>
        </button>
      </div>

      <Separator />
      <InspectorSection title="项目与目录" icon={<Folder />}>
        <InfoRow label="项目" value={project?.name ?? '未归项目'} />
        <InfoRow label="项目目录" value={project?.path ?? '—'} mono />
        <InfoRow
          label="工作目录"
          value={
            isManagedWorkspace(session.workspaceDir)
              ? '服务端托管目录'
              : (session.workspaceDir ?? '跟随默认目录')
          }
          mono
        />
      </InspectorSection>

      <InspectorSection title="模型" icon={<SlidersHorizontal />}>
        <InfoRow label="供应商" value={session.providerKind ?? '跟随默认'} />
        <InfoRow label="模型" value={session.model ?? '跟随默认'} mono />
      </InspectorSection>

      <InspectorSection title="成员" icon={<User />}>
        {members.length === 0 ? (
          <span className="text-xs text-muted-foreground">未指定成员</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {members.map((agent) => (
              <Badge key={agent.id} variant="secondary">
                {agent.name}
              </Badge>
            ))}
          </div>
        )}
      </InspectorSection>

      <InspectorSection title="附件" icon={<Folder />}>
        {props.detail === null || props.detail.attachments.length === 0 ? (
          <span className="text-xs text-muted-foreground">暂无附件</span>
        ) : (
          <ul className="space-y-1 text-xs">
            {props.detail.attachments.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {KIND_LABELS[item.kind]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </InspectorSection>

      <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3">
        <Button variant="outline" className="justify-start" onClick={props.onConfig}>
          <Settings />
          会话配置
        </Button>
        <Button variant="outline" className="justify-start" onClick={props.onArchive}>
          {session.status === 'active' ? <Archive /> : <RotateCcw />}
          {session.status === 'active' ? '归档会话' : '恢复会话'}
        </Button>
        <Button
          variant="outline"
          className="justify-start text-destructive hover:text-destructive"
          onClick={props.onDelete}
        >
          <Trash2 />
          删除会话
        </Button>
      </div>

      <div className="text-[10px] leading-relaxed text-muted-foreground">
        创建于 {new Date(session.createdAt).toLocaleString('zh-CN')}
        <br />
        更新于 {new Date(session.updatedAt).toLocaleString('zh-CN')}
      </div>
    </div>
  )
}

function InspectorSection(props: {
  title: string
  icon: ReactElement
  children: ReactElement | ReactElement[]
}): ReactElement {
  return (
    <section className="space-y-1.5 border-t border-border pt-3 first:border-t-0">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
        <span className="[&_svg]:size-3.5">{props.icon}</span>
        {props.title}
      </div>
      {props.children}
    </section>
  )
}

function InfoRow(props: { label: string; value: string; mono?: boolean }): ReactElement {
  return (
    <div className="flex gap-2 text-xs leading-5">
      <span className="w-14 shrink-0 text-muted-foreground">{props.label}</span>
      <span
        className={cn('min-w-0 flex-1 truncate', props.mono === true && 'font-mono text-[11px]')}
        title={props.value}
      >
        {props.value}
      </span>
    </div>
  )
}

function ProjectDialog(props: {
  open: boolean
  initial?: ProjectItem | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: ProjectValues) => void
}): ReactElement {
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const editing = props.initial ?? null

  useEffect(() => {
    if (props.open) {
      setName(editing?.name ?? '')
      setPath(editing?.path ?? '')
      setDescription(editing?.description ?? '')
      setError(null)
    }
  }, [props.open, editing?.name, editing?.path, editing?.description])

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (name.trim() === '') {
      setError('请输入项目名称')
      return
    }
    if (!/^(?:\/|[A-Za-z]:[\\/])/.test(path.trim())) {
      setError('请输入绝对路径')
      return
    }
    setError(null)
    props.onSubmit({
      name: name.trim(),
      path: path.trim(),
      ...(description.trim() === '' ? {} : { description: description.trim() }),
    })
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing === null ? '新建项目' : '编辑项目属性'}</DialogTitle>
          <DialogDescription>项目用于聚合会话，目录应为已存在的绝对路径。</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-1.5">
            <Label htmlFor="project-name">项目名称</Label>
            <Input
              id="project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：Colax"
              maxLength={128}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-path">文件目录</Label>
            <Input
              id="project-path"
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder="/Users/you/project"
              maxLength={700}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-description">说明</Label>
            <Input
              id="project-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="可选"
              maxLength={255}
            />
          </div>
          {error !== null && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit">{editing === null ? '创建' : '保存'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AiProductsDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>AI 产品</DialogTitle>
          <DialogDescription>这些入口正在规划中，当前版本先专注对话体验。</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {AI_PRODUCTS.map((item) => (
            <Card key={item.name} className="shadow-none">
              <CardContent className="flex items-center gap-3 p-3">
                <Avatar className="size-9">
                  <AvatarFallback>
                    <Bot className="size-4" />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{item.name}</div>
                  <div className="text-xs text-muted-foreground">{item.description}</div>
                </div>
                <Badge variant="outline">敬请期待</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SessionConfigDialog(props: {
  open: boolean
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onOpenChange: (open: boolean) => void
  onSaved: (session: SessionDetail) => void
}): ReactElement {
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('__none')
  const [workspaceDir, setWorkspaceDir] = useState('')
  const [agentIds, setAgentIds] = useState<string[]>([])
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.open && props.detail !== null) {
      setTitle(props.detail.title)
      setProjectId(props.detail.projectId ?? '__none')
      setWorkspaceDir(props.detail.workspaceDir ?? '')
      setAgentIds(props.detail.agentIds)
      setAttachments(
        props.detail.attachments.map((item) => ({
          name: item.name,
          path: item.path,
          kind: item.kind,
        })),
      )
      setError(null)
    }
  }, [props.open, props.detail])

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (props.detail === null) {
      return
    }
    if (title.trim() === '') {
      setError('请输入标题')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const result = await api.updateSession(props.detail.id, {
        title: title.trim(),
        projectId: projectId === '__none' ? null : projectId,
        workspaceDir:
          workspaceDir.trim() === ''
            ? isManagedWorkspace(props.detail.workspaceDir)
              ? props.detail.workspaceDir
              : null
            : workspaceDir.trim(),
        agentIds,
        attachments: attachments.filter((item) => item.name !== '' && item.path !== ''),
      })
      props.onSaved(result.session)
      toast.success('会话配置已保存，下一条消息会使用新目录')
      props.onOpenChange(false)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>会话配置</DialogTitle>
          <DialogDescription>修改工作目录后，下一条消息会重启运行时。</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => void save(event)}>
          <div className="space-y-1.5">
            <Label htmlFor="config-title">标题</Label>
            <Input
              id="config-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={255}
            />
          </div>
          <div className="space-y-1.5">
            <Label>项目</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">未归项目</SelectItem>
                {props.projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name} · {project.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="config-workspace">工作目录</Label>
            <Input
              id="config-workspace"
              value={workspaceDir}
              onChange={(event) => setWorkspaceDir(event.target.value)}
              placeholder="绝对路径"
              maxLength={1024}
            />
          </div>
          {props.agents.length > 0 && (
            <div className="space-y-2">
              <Label>Agents（成员）</Label>
              <div className="grid max-h-36 gap-1 overflow-y-auto rounded-lg border border-border p-2">
                {props.agents.map((agent) => (
                  <label key={agent.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={agentIds.includes(agent.id)}
                      onCheckedChange={(value) =>
                        setAgentIds((current) =>
                          value === true
                            ? [...current, agent.id]
                            : current.filter((id) => id !== agent.id),
                        )
                      }
                    />
                    {agent.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>附件索引</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setAttachments((rows) => [...rows, { name: '', path: '', kind: 'file' }])
                }
              >
                <Plus />
                添加
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              只记录路径，不上传文件；当前版本附件不会自动进入对话上下文。
            </p>
            {attachments.map((row, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <Input
                  className="w-24 shrink-0"
                  value={row.name}
                  placeholder="名称"
                  onChange={(event) =>
                    setAttachments((rows) =>
                      rows.map((item, i) =>
                        i === index ? { ...item, name: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  className="min-w-0 flex-1"
                  value={row.path}
                  placeholder="文件路径或 URL"
                  onChange={(event) =>
                    setAttachments((rows) =>
                      rows.map((item, i) =>
                        i === index ? { ...item, path: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Select
                  value={row.kind}
                  onValueChange={(kind: AttachmentDraft['kind']) =>
                    setAttachments((rows) =>
                      rows.map((item, i) => (i === index ? { ...item, kind } : item)),
                    )
                  }
                >
                  <SelectTrigger className="w-20 shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(KIND_LABELS) as AttachmentDraft['kind'][]).map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {KIND_LABELS[kind]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="移除附件"
                  onClick={() => setAttachments((rows) => rows.filter((_, i) => i !== index))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>

          {error !== null && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
