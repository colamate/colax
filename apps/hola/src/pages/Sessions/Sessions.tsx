/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  Archive,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Folder,
  FolderPlus,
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
  Send,
  Settings,
  SlidersHorizontal,
  Trash2,
  User,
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
import { describe } from '../../widgets/libs/describe-error'
import { groupSessions } from '../../widgets/libs/session-groups'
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

const SUGGESTIONS = ['你好，介绍一下你自己', '帮我梳理这个项目的结构', '给我一个今天的工作计划']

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
  const [selectedId, setSelectedId] = useState<string | null>(null)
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
  const [renameValue, setRenameValue] = useState('')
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
  }, [selectedId])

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

  const groups = useMemo(() => groupSessions(sessions, projects, view), [sessions, projects, view])
  const selected = sessions.find((item) => item.id === selectedId) ?? null
  const selectedProject = projects.find((item) => item.id === selected?.projectId) ?? null
  let lastAssistantId: number | null = null
  for (const item of messages) {
    if (item.role === 'assistant') lastAssistantId = item.id
  }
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
    } else if (frame.type === 'tool') {
      setActivity(`正在调用工具 ${frame.name}…`)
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

  const openRename = (): void => {
    if (selected === null) {
      return
    }
    setRenameValue(selected.title)
    setRenameOpen(true)
  }

  const saveRename = async (): Promise<void> => {
    if (selected === null) {
      return
    }
    const title = renameValue.trim()
    if (title === '') {
      toast.error('标题不能为空')
      return
    }
    try {
      await api.updateSession(selected.id, { title })
      setRenameOpen(false)
      await load()
      toast.success('标题已更新')
    } catch (caught) {
      toast.error(describe(caught))
    }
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
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        addFiles(event.dataTransfer.files)
      }}
    >
      {pendingAttachments.length > 0 && (
        <div className="mb-2">
          <div className="flex flex-wrap gap-1.5">
            {pendingAttachments.map((item, index) => (
              <span
                key={`${item.name}-${index}`}
                className="flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1 text-[11px]"
              >
                <Paperclip className="size-3" />
                <span className="max-w-40 truncate">{item.name}</span>
                <button
                  type="button"
                  aria-label={`移除附件 ${item.name}`}
                  className="rounded-full p-0.5 hover:bg-accent"
                  onClick={() =>
                    setPendingAttachments((current) => current.filter((_, i) => i !== index))
                  }
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            仅索引，尚未进入上下文；发送后可在会话配置中查看。
          </p>
        </div>
      )}
      <div className="flex items-end gap-2">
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
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              aria-label="添加附件"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip />
            </Button>
          </TooltipTrigger>
          <TooltipContent>添加附件（仅索引，不上传）</TooltipContent>
        </Tooltip>
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onComposerKey}
          placeholder="输入消息，Enter 发送，Shift+Enter 换行"
          rows={3}
          disabled={streaming}
          aria-label="消息输入框"
          className="max-h-48 min-h-[84px] resize-none"
        />
        {streaming ? (
          <Button
            size="icon"
            variant="destructive"
            className="shrink-0 rounded-full"
            aria-label="停止生成"
            onClick={() => void stopGeneration()}
          >
            <Square />
          </Button>
        ) : (
          <Button
            size="icon"
            className="shrink-0 rounded-full"
            aria-label="发送"
            disabled={draft.trim() === ''}
            onClick={() => void send()}
          >
            <Send />
          </Button>
        )}
      </div>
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
            'flex shrink-0 border-r border-border bg-card/70 backdrop-blur-xl transition-[width] duration-200',
            collapsed ? 'w-16' : 'w-[276px]',
          )}
        >
          {sidebar}
        </aside>
      )}

      <main className="flex min-w-0 flex-1 flex-col bg-card">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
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
                onDoubleClick={openRename}
                onClick={() => {
                  if (selected === null) return
                  openRename()
                }}
                title={selected === null ? undefined : '双击重命名'}
              >
                <span className="truncate text-[15px] font-semibold leading-5">
                  {selected?.title ?? '新对话'}
                </span>
                {selected !== null && (
                  <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                )}
              </button>
              <div className="truncate text-[10px] text-muted-foreground">
                {selected === null
                  ? pendingChat === null
                    ? '选择左侧历史，或直接输入开始新对话'
                    : '发送第一条消息后创建会话'
                  : `${selectedProject?.name ?? '默认目录'} · ${modelLabel(selected.providerKind, selected.model)}`}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  props.booting ? 'bg-amber-500' : 'bg-emerald-500',
                )}
              />
              {props.booting ? '连接中' : '已连接'}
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
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="会话属性"
                  className="xl:hidden"
                  onClick={() => setInspectorOpen(true)}
                >
                  <PanelRight />
                </Button>
              </TooltipTrigger>
              <TooltipContent>会话属性</TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="更多操作">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {selected !== null && (
                  <DropdownMenuItem onSelect={openRename}>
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

        {selected === null && pendingChat === null ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6">
            <div className="w-full max-w-2xl text-center">
              <Avatar className="mx-auto size-11 bg-gradient-to-br from-blue-500 to-indigo-500">
                <AvatarFallback className="bg-transparent text-xs font-bold text-white">
                  AI
                </AvatarFallback>
              </Avatar>
              <h1 className="mt-3 text-xl font-semibold">开始新的对话</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                直接输入问题开始；第一条消息发送后才会创建会话。
              </p>
              <div className="mt-5 text-left">{composer}</div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((item) => (
                  <Button
                    key={item}
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setDraft(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">也可以从左侧选择历史会话。</p>
            </div>
          </div>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              {historyLoading && messages.length === 0 ? (
                <div className="flex justify-center py-12">
                  <Spinner className="size-6" />
                </div>
              ) : messages.length === 0 ? (
                <div className="mx-auto mt-[8vh] max-w-lg text-center">
                  <Avatar className="mx-auto size-11 bg-gradient-to-br from-blue-500 to-indigo-500">
                    <AvatarFallback className="bg-transparent text-xs font-bold text-white">
                      AI
                    </AvatarFallback>
                  </Avatar>
                  <h2 className="mt-3 text-lg font-semibold">
                    开始和 {selected?.title ?? '新对话'} 对话
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    消息由 DeepSeek Harness 运行时生成，目录使用会话配置的工作区。
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((item) => (
                      <Button
                        key={item}
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() => setDraft(item)}
                      >
                        {item}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto flex max-w-3xl flex-col gap-3">
                  {messages.map((item) => {
                    if (item.role === 'stopped') {
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-center gap-1.5 py-1 text-[11px] text-muted-foreground"
                        >
                          <Square className="size-3" />
                          {item.text || '已停止生成'}
                        </div>
                      )
                    }
                    const assistant = item.role === 'assistant'
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'flex flex-col gap-1',
                          assistant ? 'items-start' : 'items-end',
                        )}
                      >
                        <div
                          className={cn(
                            'flex max-w-[min(72%,680px)] items-start gap-2',
                            !assistant && 'justify-end',
                          )}
                        >
                          {assistant && (
                            <Avatar className="size-7 bg-gradient-to-br from-blue-500 to-indigo-500">
                              <AvatarFallback className="bg-transparent text-[10px] font-bold text-white">
                                AI
                              </AvatarFallback>
                            </Avatar>
                          )}
                          <div
                            className={cn(
                              'whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-6',
                              assistant
                                ? 'rounded-bl-md bg-muted'
                                : 'rounded-br-md bg-primary text-primary-foreground',
                            )}
                          >
                            {item.text}
                          </div>
                        </div>
                        <div
                          className={cn(
                            'flex items-center gap-1 text-[10px] text-muted-foreground',
                            assistant ? 'pl-9' : 'pr-1',
                          )}
                        >
                          <span>{timeLabel(item.createdAt)}</span>
                          {assistant && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-5 gap-1 px-1 text-[10px]"
                                aria-label="复制 AI 消息"
                                onClick={() => void copyText(item.text)}
                              >
                                <Copy className="size-3" />
                                复制
                              </Button>
                              {item.id === lastAssistantId && !streaming && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-5 gap-1 px-1 text-[10px]"
                                  aria-label="重新生成"
                                  onClick={() => void regenerate()}
                                >
                                  <RefreshCw className="size-3" />
                                  重新生成
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {streaming && (
                    <div className="flex items-start gap-2">
                      <Avatar className="size-7 bg-gradient-to-br from-blue-500 to-indigo-500">
                        <AvatarFallback className="bg-transparent text-[10px] font-bold text-white">
                          AI
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-muted px-3.5 py-2.5 text-xs text-muted-foreground">
                        <Spinner className="size-3.5" />
                        {activity ?? '正在回复…'}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <footer className="border-t border-border px-4 py-3">
              <div className="mb-2 flex items-center gap-2">
                {selected === null ? (
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Cpu className="size-3.5" />
                    默认模型
                  </span>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1.5 px-2 text-xs text-muted-foreground"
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
                              selected.providerKind === choice.kind &&
                                selected.model === choice.model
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
                {streaming && (
                  <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Spinner className="size-3" />
                    {activity ?? '正在回复…'}
                  </span>
                )}
                {stopped && !streaming && (
                  <span className="text-[11px] text-muted-foreground">已停止</span>
                )}
              </div>
              {composer}
            </footer>
          </>
        )}
      </main>

      {!mobile && (
        <aside className="hidden w-[304px] shrink-0 border-l border-border bg-card/70 xl:block">
          {inspector}
        </aside>
      )}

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

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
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

function Sidebar(props: {
  accountName: string
  email: string
  sessions: SessionItem[]
  groups: ReturnType<typeof groupSessions>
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

  return (
    <div className="flex h-full w-full flex-col p-3">
      <div className="flex items-center gap-2 px-2 pb-3 pt-1">
        <span className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 text-sm font-bold text-white">
          H
        </span>
        <Brand />
        <Badge variant="secondary" className="ml-auto">
          Beta
        </Badge>
        {props.showCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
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

      <Button className="mb-2 w-full" onClick={props.onNewChat}>
        <Plus />
        新对话
      </Button>

      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-accent"
        onClick={props.onOpenAiProducts}
      >
        <Bot className="size-4" />
        AI 产品
        <Badge variant="outline" className="ml-auto">
          敬请期待
        </Badge>
      </button>

      <div className="flex items-center justify-between px-2 pb-1 pt-4 text-xs font-semibold text-muted-foreground">
        <span>
          对话
          <span className="ml-1.5 font-medium">{props.sessions.length}</span>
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
        {props.sessions.length === 0 ? (
          <div className="mt-8 text-center text-sm text-muted-foreground">还没有会话</div>
        ) : (
          props.groups.map((group) => (
            <div key={group.key} className="mb-1.5">
              {props.view === 'project' && (
                <div className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Folder className="size-3.5" />
                  <span className="truncate">{group.label}</span>
                  <span className="ml-auto font-medium">{group.sessions.length}</span>
                  {group.projectId !== null && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6"
                          aria-label={`在 ${group.label} 中新建对话`}
                          onClick={() => props.onNewChatInProject(group.projectId as string)}
                        >
                          <Plus />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>在该项目中新建对话</TooltipContent>
                    </Tooltip>
                  )}
                </div>
              )}
              {group.sessions.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'group flex items-center gap-1 rounded-lg transition-colors hover:bg-accent',
                    item.id === props.selectedId && 'bg-accent',
                  )}
                >
                  {props.selectMode && (
                    <Checkbox
                      className="ml-2"
                      checked={props.checked.has(item.id)}
                      onCheckedChange={(value) => props.onCheck(item.id, value === true)}
                      aria-label={`选择 ${item.title}`}
                    />
                  )}
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-baseline justify-between gap-2 px-2.5 py-2 text-left"
                    onClick={() => props.onSelect(item.id)}
                    title={item.title}
                  >
                    <span className="truncate text-[13px] font-medium">{item.title}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {timeLabel(item.updatedAt)}
                    </span>
                  </button>
                  {!props.selectMode && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="mr-1 size-7 shrink-0 text-muted-foreground opacity-100 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100"
                          aria-label={`删除 ${item.title}`}
                          onClick={(event) => {
                            event.stopPropagation()
                            props.onDeleteSession(item.id)
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>删除会话</TooltipContent>
                    </Tooltip>
                  )}
                </div>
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
  onOpenChange: (open: boolean) => void
  onSubmit: (values: ProjectValues) => void
}): ReactElement {
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.open) {
      setName('')
      setPath('')
      setDescription('')
      setError(null)
    }
  }, [props.open])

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
          <DialogTitle>新建项目</DialogTitle>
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
            <Button type="submit">创建</Button>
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
