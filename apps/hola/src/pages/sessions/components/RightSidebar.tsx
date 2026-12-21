/**
 * @name RightSidebar.tsx
 * @description 会话右侧栏：工作区文件树 + 文件预览标签。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  ChevronRight,
  Eye,
  EyeOff,
  File,
  Folder,
  FolderOpen,
  Globe,
  ListChecks,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Markdown } from '@/widgets/ui/markdown'
import { Spinner } from '@/widgets/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { api } from '../../../widgets/api/api'
import type { PlanStatus } from '../../../widgets/api/interface/sessions'
import type {
  WorkspaceEntry,
  WorkspaceFile,
  WorkspaceSearchMatch,
  WorkspaceTerminalResult,
} from '../../../widgets/api/interface/workspace'
import { describe } from '../../../widgets/lib/describe-error'
import { cx } from '../../../widgets/lib/cx'
import { normalizeBrowserUrl } from '../lib/browser-url'
import { terminalExitSummary, terminalOutputText } from '../lib/terminal-format'
import styles from './RightSidebar.module.css'

interface FilesTab {
  readonly key: 'files'
  readonly title: '文件'
}

interface PreviewTab {
  readonly key: string
  readonly title: string
  readonly path: string
}

interface PlanTab {
  readonly key: 'plan'
  readonly title: '计划'
}

interface BrowserTab {
  readonly key: 'browser'
  readonly title: '浏览器'
}

interface TerminalTab {
  readonly key: 'terminal'
  readonly title: '终端'
}

interface TerminalEntry {
  readonly id: number
  readonly command: string
  readonly running: boolean
  readonly result?: WorkspaceTerminalResult
  readonly error?: string
}

type Tab = FilesTab | PreviewTab | PlanTab | BrowserTab | TerminalTab

const FILES_TAB: FilesTab = { key: 'files', title: '文件' }
const PLAN_TAB: PlanTab = { key: 'plan', title: '计划' }
const BROWSER_TAB: BrowserTab = { key: 'browser', title: '浏览器' }
const TERMINAL_TAB: TerminalTab = { key: 'terminal', title: '终端' }

const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  pending: '待审阅',
  approved: '已批准',
  rejected: '已驳回',
  dismissed: '已忽略',
}

function isPreview(tab: Tab): tab is PreviewTab {
  return (
    tab.key !== 'files' && tab.key !== 'plan' && tab.key !== 'browser' && tab.key !== 'terminal'
  )
}

function mediaPreviewKind(path: string): 'image' | 'pdf' | null {
  const lower = path.toLowerCase()
  if (/\.(?:png|jpe?g|gif|webp|svg)$/.test(lower)) return 'image'
  if (lower.endsWith('.pdf')) return 'pdf'
  return null
}

function isMarkdownPath(path: string): boolean {
  return /\.(?:md|mdx)$/i.test(path)
}

/**
 * 会话右侧栏：工作区文件树 + 文件预览标签。
 * 对应 DSH 右侧 Sidebar 的核心用法，按会话工作区列出文件。
 */
export function RightSidebar(props: {
  open: boolean
  sessionId: string | null
  /** 从对话文件链接发起的打开请求；seq 变化时即使路径相同也重新定位。 */
  request?: { path: string; line: number | null; seq: number } | null
  /** 当前会话计划文档；存在时保证右侧栏有「计划」标签并自动激活。 */
  plan?: { document: string; status: PlanStatus | null } | null
  onPlanDecision?: (decision: PlanStatus) => void
  onClose: () => void
}): ReactElement | null {
  const [tabs, setTabs] = useState<Tab[]>([FILES_TAB])
  const [activeKey, setActiveKey] = useState('files')
  const [listings, setListings] = useState<Record<string, WorkspaceEntry[]>>({})
  const [root, setRoot] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [loading, setLoading] = useState<Set<string>>(() => new Set())
  const [showHidden, setShowHidden] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [files, setFiles] = useState<Record<string, WorkspaceFile>>({})
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({})
  const [searchQuery, setSearchQuery] = useState('')
  const [searchMatches, setSearchMatches] = useState<WorkspaceSearchMatch[] | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [browserInput, setBrowserInput] = useState('')
  const [browserHistory, setBrowserHistory] = useState<string[]>([])
  const [browserIndex, setBrowserIndex] = useState(-1)
  const [browserFrameKey, setBrowserFrameKey] = useState(0)
  const [browserError, setBrowserError] = useState<string | null>(null)
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([])
  const [terminalInput, setTerminalInput] = useState('')
  const [terminalRunning, setTerminalRunning] = useState(false)
  const codeRef = useRef<HTMLDivElement>(null)
  const terminalSeqRef = useRef(0)
  const browserUrl = browserIndex >= 0 ? (browserHistory[browserIndex] ?? '') : ''

  const sessionId = props.sessionId

  // 对话中的文件链接请求：追加/激活对应预览标签页并记录目标行号。
  useEffect(() => {
    if (
      !props.open ||
      sessionId === null ||
      props.request === null ||
      props.request === undefined
    ) {
      return
    }
    const path = props.request.path
    const title = path.split(/[\\/]/).filter(Boolean).pop() ?? path
    setTabs((current) =>
      current.some((tab) => isPreview(tab) && tab.path === path)
        ? current
        : [...current, { key: path, title, path }],
    )
    setActiveKey(path)
  }, [props.open, sessionId, props.request?.path, props.request?.seq])

  useEffect(() => {
    setTabs([FILES_TAB])
    setActiveKey('files')
    setListings({})
    setExpanded(new Set())
    setRoot(null)
    setError(null)
    setFiles({})
    setPreviewError(null)
    setSearchQuery('')
    setSearchMatches(null)
    setSearchError(null)
    setTerminalEntries([])
    setTerminalInput('')
    setTerminalRunning(false)
    setMediaUrls((current) => {
      for (const url of Object.values(current)) URL.revokeObjectURL(url)
      return {}
    })
  }, [sessionId])

  const planDocument = props.plan?.document ?? null
  useEffect(() => {
    if (!props.open || sessionId === null || planDocument === null || planDocument === '') return
    setTabs((current) =>
      current.some((tab) => tab.key === 'plan') ? current : [...current, PLAN_TAB],
    )
    setActiveKey('plan')
  }, [props.open, sessionId, planDocument])

  const loadDirectory = useCallback(
    async (path?: string): Promise<void> => {
      if (sessionId === null) return
      const key = path ?? ''
      setLoading((current) => new Set(current).add(key))
      try {
        const result = await api.listWorkspace(sessionId, path)
        setRoot(result.root)
        setListings((current) => ({ ...current, [result.path]: result.entries }))
        setError(null)
      } catch (caught) {
        setError(describe(caught))
      } finally {
        setLoading((current) => {
          const next = new Set(current)
          next.delete(key)
          return next
        })
      }
    },
    [sessionId],
  )

  useEffect(() => {
    if (!props.open || sessionId === null) return
    setListings({})
    setExpanded(new Set())
    void loadDirectory()
  }, [props.open, sessionId, reloadKey, loadDirectory])

  useEffect(() => {
    if (!props.open || !isPreviewActive(activeKey)) return undefined
    const tab = tabs.find((item) => item.key === activeKey)
    if (tab === undefined || !isPreview(tab)) return undefined
    if (sessionId === null) return undefined
    if (mediaPreviewKind(tab.path) !== null) {
      if (mediaUrls[tab.path] !== undefined) return undefined
      let cancelled = false
      setPreviewLoading(true)
      setPreviewError(null)
      api
        .fetchWorkspaceRaw(sessionId, tab.path)
        .then((blob) => {
          if (cancelled) return
          const url = URL.createObjectURL(blob)
          setMediaUrls((current) => ({ ...current, [tab.path]: url }))
        })
        .catch((caught: unknown) => {
          if (!cancelled) setPreviewError(describe(caught))
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false)
        })
      return () => {
        cancelled = true
      }
    }
    if (files[tab.path] !== undefined) return undefined
    let cancelled = false
    setPreviewLoading(true)
    setPreviewError(null)
    api
      .readWorkspaceFile(sessionId, tab.path)
      .then((file) => {
        if (!cancelled) setFiles((current) => ({ ...current, [tab.path]: file }))
      })
      .catch((caught: unknown) => {
        if (!cancelled) setPreviewError(describe(caught))
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeKey, tabs, files, sessionId, props.open, mediaUrls])

  const activeTab = tabs.find((tab) => tab.key === activeKey) ?? FILES_TAB
  const activePreview = isPreview(activeTab) ? files[activeTab.path] : undefined
  const activePath = isPreview(activeTab) ? activeTab.path : ''
  const activeRequestLine =
    props.request !== null &&
    props.request !== undefined &&
    isPreview(activeTab) &&
    props.request.path === activeTab.path
      ? props.request.line
      : null

  useEffect(() => {
    if (!props.open || activeRequestLine === null || activePreview === undefined) return
    const target = codeRef.current?.querySelector<HTMLElement>(
      `[data-line="${String(activeRequestLine)}"]`,
    )
    target?.scrollIntoView({ block: 'center' })
  }, [props.open, activeRequestLine, props.request?.seq, activePreview])

  if (!props.open || sessionId === null) return null

  const toggleDirectory = async (path: string): Promise<void> => {
    if (expanded.has(path)) {
      setExpanded((current) => {
        const next = new Set(current)
        next.delete(path)
        return next
      })
      return
    }
    setExpanded((current) => new Set(current).add(path))
    if (listings[path] === undefined) {
      await loadDirectory(path)
    }
  }

  const openPath = (path: string, title?: string): void => {
    const name = title ?? path.split(/[\\/]/).filter(Boolean).pop() ?? path
    setTabs((current) => {
      if (current.some((tab) => tab.key === path)) return current
      return [...current, { key: path, title: name, path }]
    })
    setActiveKey(path)
  }

  const openFile = (entry: WorkspaceEntry): void => {
    openPath(entry.path, entry.name)
  }

  const runSearch = async (): Promise<void> => {
    const term = searchQuery.trim()
    if (sessionId === null || term === '') {
      setSearchMatches(null)
      setSearchError(null)
      return
    }
    setSearchLoading(true)
    setSearchError(null)
    try {
      const result = await api.searchWorkspace(sessionId, term)
      setSearchMatches([...result.matches])
    } catch (caught) {
      setSearchError(describe(caught))
      setSearchMatches([])
    } finally {
      setSearchLoading(false)
    }
  }

  const openBrowser = (): void => {
    setTabs((current) =>
      current.some((tab) => tab.key === 'browser') ? current : [...current, BROWSER_TAB],
    )
    setActiveKey('browser')
  }

  const openTerminal = (): void => {
    setTabs((current) =>
      current.some((tab) => tab.key === 'terminal') ? current : [...current, TERMINAL_TAB],
    )
    setActiveKey('terminal')
  }

  const runTerminal = async (): Promise<void> => {
    const command = terminalInput.trim()
    if (command === '' || terminalRunning || sessionId === null) return
    const entryId = terminalSeqRef.current + 1
    terminalSeqRef.current = entryId
    setTerminalEntries((current) => [...current, { id: entryId, command, running: true }])
    setTerminalInput('')
    setTerminalRunning(true)
    try {
      const result = await api.runWorkspaceTerminal(sessionId, { command })
      setTerminalEntries((current) =>
        current.map((entry) =>
          entry.id === entryId ? { ...entry, running: false, result } : entry,
        ),
      )
    } catch (caught) {
      setTerminalEntries((current) =>
        current.map((entry) =>
          entry.id === entryId ? { ...entry, running: false, error: describe(caught) } : entry,
        ),
      )
    } finally {
      setTerminalRunning(false)
    }
  }

  const navigateBrowser = (input: string): void => {
    const result = normalizeBrowserUrl(input)
    if (!result.ok) {
      setBrowserError(result.message)
      return
    }
    setBrowserError(null)
    setTabs((current) =>
      current.some((tab) => tab.key === 'browser') ? current : [...current, BROWSER_TAB],
    )
    setActiveKey('browser')
    setBrowserHistory((current) => {
      const next = [...current.slice(0, browserIndex + 1), result.url]
      setBrowserIndex(next.length - 1)
      return next
    })
    setBrowserInput(result.url)
    setBrowserFrameKey((key) => key + 1)
  }

  const stepBrowser = (delta: number): void => {
    const next = browserIndex + delta
    if (next < 0 || next >= browserHistory.length) return
    setBrowserIndex(next)
    setBrowserInput(browserHistory[next] ?? '')
    setBrowserError(null)
    setBrowserFrameKey((key) => key + 1)
  }

  const closeTab = (key: string): void => {
    if (key === 'files') return
    setTabs((current) => current.filter((tab) => tab.key !== key))
    if (activeKey === key) setActiveKey('files')
  }

  const renderTree = (path: string, depth: number): ReactElement[] => {
    const entries = listings[path] ?? []
    const visible = entries.filter((entry) => showHidden || !entry.hidden)
    return visible.flatMap((entry) => {
      if (entry.kind === 'directory') {
        const isOpen = expanded.has(entry.path)
        const childLoading = loading.has(entry.path)
        return [
          <button
            key={entry.path}
            type="button"
            className={styles.row}
            style={{ paddingLeft: 12 + depth * 14 }}
            aria-expanded={isOpen}
            onClick={() => void toggleDirectory(entry.path)}
          >
            <ChevronRight className={cx(styles.chevron, isOpen && styles.chevronOpen)} />
            {isOpen ? <FolderOpen /> : <Folder />}
            <span className={styles.name}>{entry.name}</span>
            {childLoading && <Spinner className={styles.rowSpinner} />}
          </button>,
          ...(isOpen ? renderTree(entry.path, depth + 1) : []),
        ]
      }
      if (entry.kind === 'file') {
        return [
          <button
            key={entry.path}
            type="button"
            className={styles.row}
            style={{ paddingLeft: 26 + depth * 14 }}
            onClick={() => openFile(entry)}
          >
            <File />
            <span className={styles.name}>{entry.name}</span>
          </button>,
        ]
      }
      return [
        <div
          key={entry.path}
          className={cx(styles.row, styles.rowDisabled)}
          style={{ paddingLeft: 26 + depth * 14 }}
        >
          <File />
          <span className={styles.name}>{entry.name}</span>
        </div>,
      ]
    })
  }

  const preview = isPreview(activeTab) ? files[activeTab.path] : undefined

  return (
    <aside className={cx('wgt-RightSidebar', styles.panel)} aria-label="右侧边栏">
      <div className={styles.tabs}>
        {tabs.map((tab) => (
          <div key={tab.key} className={cx(styles.tab, tab.key === activeKey && styles.tabActive)}>
            <button
              type="button"
              className={styles.tabButton}
              onClick={() => setActiveKey(tab.key)}
            >
              {tab.key === 'files' ? (
                <Folder />
              ) : tab.key === 'plan' ? (
                <ListChecks />
              ) : tab.key === 'browser' ? (
                <Globe />
              ) : tab.key === 'terminal' ? (
                <Terminal />
              ) : (
                <File />
              )}
              <span>{tab.title}</span>
            </button>
            {tab.key !== 'files' && (
              <button
                type="button"
                className={styles.tabClose}
                aria-label={`关闭 ${tab.title}`}
                onClick={() => closeTab(tab.key)}
              >
                <X />
              </button>
            )}
          </div>
        ))}
        <div className={styles.tabActions}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="打开终端" onClick={openTerminal}>
                <Terminal />
              </Button>
            </TooltipTrigger>
            <TooltipContent>终端</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="打开浏览器" onClick={openBrowser}>
                <Globe />
              </Button>
            </TooltipTrigger>
            <TooltipContent>内嵌浏览器</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="收起右侧边栏" onClick={props.onClose}>
                <X />
              </Button>
            </TooltipTrigger>
            <TooltipContent>收起右侧边栏</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {activeTab === FILES_TAB ? (
        <div className={styles.files}>
          <div className={styles.toolbar}>
            <span className={styles.root} title={root ?? undefined}>
              {root ?? '工作区'}
            </span>
            <div className={styles.toolbarActions}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="刷新文件"
                    onClick={() => setReloadKey((value) => value + 1)}
                  >
                    <RefreshCw />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>刷新</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={showHidden ? '隐藏隐藏项' : '显示隐藏项'}
                    aria-pressed={showHidden}
                    onClick={() => setShowHidden((value) => !value)}
                  >
                    {showHidden ? <Eye /> : <EyeOff />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{showHidden ? '隐藏隐藏项' : '显示隐藏项'}</TooltipContent>
              </Tooltip>
            </div>
          </div>
          <div className={styles.searchRow}>
            <input
              className={styles.searchInput}
              aria-label="搜索工作区文件"
              data-testid="workspace-search"
              placeholder="搜索文件名或内容，回车搜索"
              value={searchQuery}
              onChange={(event) => {
                const value = event.target.value
                setSearchQuery(value)
                if (value.trim() === '') {
                  setSearchMatches(null)
                  setSearchError(null)
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void runSearch()
                }
              }}
            />
            <Button variant="outline" size="sm" onClick={() => void runSearch()}>
              搜索
            </Button>
          </div>
          {searchQuery.trim() !== '' && searchMatches !== null ? (
            <div className={styles.results} data-testid="workspace-search-results">
              {searchLoading && (
                <div className={styles.center}>
                  <Spinner />
                </div>
              )}
              {searchError !== null && <p className={styles.errorText}>{searchError}</p>}
              {!searchLoading && searchMatches.length === 0 && searchError === null && (
                <p className={styles.empty}>没有匹配的文件</p>
              )}
              {searchMatches.map((match, index) => (
                <button
                  key={`${match.path}-${String(index)}`}
                  type="button"
                  className={styles.result}
                  data-testid="workspace-search-result"
                  disabled={match.kind === 'directory'}
                  onClick={() => openPath(match.path, match.name)}
                >
                  <span className={styles.resultName}>{match.name}</span>
                  <span className={styles.resultSnippet}>
                    {match.line === null
                      ? match.snippet
                      : `L${String(match.line)} · ${match.snippet}`}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className={styles.tree}>
              {loading.has('') && listings[root ?? ''] === undefined && (
                <div className={styles.center}>
                  <Spinner />
                </div>
              )}
              {error !== null && (
                <div className={styles.error}>
                  <p>{error}</p>
                  <Button variant="outline" size="sm" onClick={() => setReloadKey((v) => v + 1)}>
                    重试
                  </Button>
                </div>
              )}
              {root !== null && listings[root] !== undefined && renderTree(root, 0)}
              {root !== null && listings[root]?.length === 0 && (
                <p className={styles.empty}>目录为空</p>
              )}
            </div>
          )}
        </div>
      ) : activeTab.key === 'browser' ? (
        <div className={styles.browser} data-testid="workspace-browser">
          <div className={styles.browserBar}>
            <Button
              variant="ghost"
              size="iconSm"
              aria-label="后退"
              disabled={browserIndex <= 0}
              onClick={() => stepBrowser(-1)}
            >
              ←
            </Button>
            <Button
              variant="ghost"
              size="iconSm"
              aria-label="前进"
              disabled={browserIndex >= browserHistory.length - 1}
              onClick={() => stepBrowser(1)}
            >
              →
            </Button>
            <Button
              variant="ghost"
              size="iconSm"
              aria-label="刷新浏览器"
              disabled={browserUrl === ''}
              onClick={() => setBrowserFrameKey((key) => key + 1)}
            >
              <RefreshCw />
            </Button>
            <input
              className={styles.browserInput}
              aria-label="浏览器地址"
              data-testid="workspace-browser-url"
              placeholder="输入 http(s) 地址，回车打开"
              value={browserInput}
              onChange={(event) => setBrowserInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  navigateBrowser(browserInput)
                }
              }}
            />
            <Button variant="outline" size="sm" onClick={() => navigateBrowser(browserInput)}>
              打开
            </Button>
          </div>
          {browserError !== null && (
            <p className={styles.errorText} data-testid="workspace-browser-error" role="alert">
              {browserError}
            </p>
          )}
          <p className={styles.browserNote}>内嵌页面在沙箱 iframe 中运行，不注入宿主脚本或权限。</p>
          {browserUrl !== '' && (
            <iframe
              key={browserFrameKey}
              className={styles.browserFrame}
              data-testid="workspace-browser-frame"
              title="内嵌浏览器"
              src={browserUrl}
              sandbox="allow-scripts allow-forms allow-popups"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      ) : activeTab.key === 'terminal' ? (
        <div className={styles.terminal} data-testid="workspace-terminal">
          <div className={styles.terminalOutput}>
            {terminalEntries.length === 0 && (
              <p className={styles.empty}>在工作区根目录执行 shell 命令，单次最长 15 秒。</p>
            )}
            {terminalEntries.map((entry) => (
              <div
                key={entry.id}
                className={styles.terminalEntry}
                data-testid="workspace-terminal-entry"
              >
                <div className={styles.terminalCommand}>
                  <span className={styles.terminalPrompt}>$</span>
                  <span>{entry.command}</span>
                </div>
                {entry.running ? (
                  <div className={styles.terminalPending}>正在执行…</div>
                ) : entry.error !== undefined ? (
                  <div className={styles.terminalError} role="alert">
                    {entry.error}
                  </div>
                ) : (
                  entry.result !== undefined && (
                    <>
                      <pre className={styles.terminalPre} data-testid="workspace-terminal-output">
                        {terminalOutputText(entry.result)}
                      </pre>
                      <div className={styles.terminalMeta}>
                        <span>{terminalExitSummary(entry.result)}</span>
                        <span>cwd: {entry.result.cwd}</span>
                      </div>
                    </>
                  )
                )}
              </div>
            ))}
          </div>
          <form
            className={styles.terminalForm}
            onSubmit={(event) => {
              event.preventDefault()
              void runTerminal()
            }}
          >
            <input
              className={styles.terminalInput}
              aria-label="终端命令"
              data-testid="workspace-terminal-input"
              placeholder="输入 shell 命令，回车执行"
              value={terminalInput}
              onChange={(event) => setTerminalInput(event.target.value)}
            />
            <Button
              type="submit"
              size="sm"
              data-testid="workspace-terminal-run"
              disabled={terminalRunning || terminalInput.trim() === ''}
            >
              运行
            </Button>
          </form>
        </div>
      ) : activeTab.key === 'plan' ? (
        <div className={styles.plan} data-testid="plan-panel">
          <div className={styles.planHead}>
            <span className={styles.previewName}>计划文档</span>
            {props.plan?.status !== null && props.plan?.status !== undefined && (
              <Badge
                variant={
                  props.plan.status === 'approved'
                    ? 'default'
                    : props.plan.status === 'rejected'
                      ? 'destructive'
                      : 'secondary'
                }
                data-testid="plan-status"
              >
                {PLAN_STATUS_LABELS[props.plan.status]}
              </Badge>
            )}
          </div>
          <div className={styles.planBody}>
            <Markdown>{planDocument ?? ''}</Markdown>
          </div>
          {props.plan?.status === 'pending' && (
            <div className={styles.planActions}>
              <Button
                variant="ghost"
                size="sm"
                data-testid="plan-dismiss"
                onClick={() => props.onPlanDecision?.('dismissed')}
              >
                忽略
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="plan-reject"
                onClick={() => props.onPlanDecision?.('rejected')}
              >
                驳回
              </Button>
              <Button
                size="sm"
                data-testid="plan-approve"
                onClick={() => props.onPlanDecision?.('approved')}
              >
                批准计划
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.preview}>
          <div className={styles.previewHead}>
            <span className={styles.previewName}>{activeTab.title}</span>
            {preview !== undefined && (
              <span className={styles.previewSize}>
                {preview.size < 1024
                  ? `${String(preview.size)} B`
                  : `${(preview.size / 1024).toFixed(1)} KB`}
              </span>
            )}
          </div>
          {previewLoading && (
            <div className={styles.center}>
              <Spinner />
            </div>
          )}
          {previewError !== null && <p className={styles.errorText}>{previewError}</p>}
          {mediaPreviewKind(activePath) === 'image' && mediaUrls[activePath] !== undefined && (
            <img
              className={styles.previewImage}
              data-testid="workspace-image-preview"
              src={mediaUrls[activePath]}
              alt={activeTab.title}
            />
          )}
          {mediaPreviewKind(activePath) === 'pdf' && mediaUrls[activePath] !== undefined && (
            <iframe
              className={styles.previewFrame}
              data-testid="workspace-pdf-preview"
              title={activeTab.title}
              src={mediaUrls[activePath]}
            />
          )}
          {preview !== undefined && mediaPreviewKind(activePath) === null && (
            <>
              {preview.binary ? (
                <p className={styles.empty}>二进制文件暂不支持预览。</p>
              ) : preview.truncated ? (
                <p className={styles.empty}>文件超过 512KB，暂不预览。</p>
              ) : isMarkdownPath(activePath) ? (
                <div className={styles.markdownPreview} data-testid="workspace-markdown-preview">
                  <Markdown>{preview.content ?? ''}</Markdown>
                </div>
              ) : (
                <div ref={codeRef} className={styles.code} role="region" aria-label="文件内容">
                  {(preview.content ?? '').split('\n').map((line, index) => {
                    const lineNumber = index + 1
                    return (
                      <div
                        key={lineNumber}
                        data-line={lineNumber}
                        className={cx(
                          styles.codeLine,
                          activeRequestLine === lineNumber && styles.codeLineActive,
                        )}
                      >
                        <span className={styles.lineNumber}>{lineNumber}</span>
                        <span className={styles.lineText}>{line === '' ? ' ' : line}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  )
}

function isPreviewActive(key: string): boolean {
  return key !== 'files' && key !== 'plan' && key !== 'browser' && key !== 'terminal'
}
