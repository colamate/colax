/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { ChevronRight, Eye, EyeOff, File, Folder, FolderOpen, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Spinner } from '@/widgets/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { api } from '../../../widgets/api/api'
import type { WorkspaceEntry, WorkspaceFile } from '../../../widgets/api/interface/workspace'
import { describe } from '../../../widgets/lib/describe-error'
import { cx } from '../../../widgets/lib/cx'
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

type Tab = FilesTab | PreviewTab

const FILES_TAB: FilesTab = { key: 'files', title: '文件' }

function isPreview(tab: Tab): tab is PreviewTab {
  return tab.key !== 'files'
}

/**
 * 会话右侧栏：工作区文件树 + 文件预览标签。
 * 对应 DSH 右侧 Sidebar 的核心用法，按会话工作区列出文件。
 */
export function RightSidebar(props: {
  open: boolean
  sessionId: string | null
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

  const sessionId = props.sessionId

  useEffect(() => {
    setTabs([FILES_TAB])
    setActiveKey('files')
    setListings({})
    setExpanded(new Set())
    setRoot(null)
    setError(null)
    setFiles({})
    setPreviewError(null)
  }, [sessionId])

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
    if (!props.open || !isPreviewActive(activeKey)) return
    const tab = tabs.find((item) => item.key === activeKey)
    if (tab === undefined || !isPreview(tab) || files[tab.path] !== undefined) return
    if (sessionId === null) return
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
  }, [activeKey, tabs, files, sessionId, props.open])

  if (!props.open || sessionId === null) return null

  const activeTab = tabs.find((tab) => tab.key === activeKey) ?? FILES_TAB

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

  const openFile = (entry: WorkspaceEntry): void => {
    const key = entry.path
    setTabs((current) => {
      if (current.some((tab) => tab.key === key)) return current
      return [...current, { key, title: entry.name, path: entry.path }]
    })
    setActiveKey(key)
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
              {tab.key === 'files' ? <Folder /> : <File />}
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
          {preview !== undefined && (
            <>
              {preview.binary ? (
                <p className={styles.empty}>二进制文件暂不支持预览。</p>
              ) : preview.truncated ? (
                <p className={styles.empty}>文件超过 512KB，暂不预览。</p>
              ) : (
                <pre className={styles.code}>{preview.content}</pre>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  )
}

function isPreviewActive(key: string): boolean {
  return key !== 'files'
}
