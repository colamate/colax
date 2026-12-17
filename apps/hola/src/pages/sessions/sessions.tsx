/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { ChevronDown } from 'lucide-react'

import { Alert } from '@/widgets/ui/alert'
import { Button } from '@/widgets/ui/button'
import { ConfirmDialog } from '@/widgets/ui/confirm-dialog'
import { Sheet, SheetContent } from '@/widgets/ui/sheet'
import { Spinner } from '@/widgets/ui/spinner'
import { copyText } from '../../widgets/lib/clipboard'
import { cx } from '../../widgets/lib/cx'
import type { AuthState, MeResponse } from '../../widgets/api/interface/auth'
import type { Preferences } from '../../common/config/preferences'
import { buildConversation } from '../../widgets/lib/chat-turns'
import { mergeLiveMessages } from './lib/chat-stream'
import { resolveModelLabel } from '../../widgets/lib/model-label'
import { resolveModelReadiness } from '../../widgets/lib/model-readiness'
import { sessionModelView, sessionSubtitle } from './lib/session-content'
import { useSessionData } from './module/data/useSessionData'
import { useSessionChat } from './module/chat/useSessionChat'
import { useSessionMutations } from './module/mutations/useSessionMutations'
import { useSidebarShortcuts } from './module/data/useSidebarShortcuts'
import { SettingsDrawer } from './components/SettingsDrawer'
import { LeftSider } from './components/LeftSider'
import { SessionHeader } from './components/SessionHeader'
import { RightSidebar } from './components/RightSidebar'
import { SessionViewTabs, type SessionView } from './components/SessionViewTabs'
import { TrajectoryPanel } from './components/trajectory/TrajectoryPanel'
import { Composer, type ModelChoice } from './components/Composer'
import type { ModelSelection } from './interface/types'
import { expandModelChoices } from './lib/provider-models'
import { MessageThread } from './components/MessageThread'
import { ConversationMarks } from './components/ConversationMarks'
import { buildConversationMarks } from './lib/conversation-marks'
import { chatPresentationOf } from './lib/chat-presentation'
import { conversationUsage, formatOutputSpeed, formatTokenCount } from './lib/turn-stats'
import { appendQuote } from './lib/quote'
import { EmptyStates } from './components/EmptyStates'
import { Inspector } from './components/Inspector'
import { ProjectDialog } from './components/dialogs/ProjectDialog'
import { ProjectRenameDialog, SessionRenameDialog } from './components/dialogs/RenameDialogs'
import { AiProductsDialog } from './components/dialogs/AiProductsDialog'
import { SessionConfigDialog } from './components/dialogs/SessionConfigDialog'
import styles from './sessions.module.css'

const Assets = lazy(() => import('../assets/assets').then((module) => ({ default: module.Assets })))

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
  const data = useSessionData()
  const readiness = useMemo(() => resolveModelReadiness(data.providers), [data.providers])
  // 后端运行状态同时驱动输入门禁与实时进度轮询。
  const sessionRunning = data.selected?.runtimeState === 'running'
  const chat = useSessionChat({
    selectedId: data.selectedId,
    detail: data.detail,
    load: data.load,
    setDetail: data.setDetail,
    claimCreatedSession: data.claimCreatedSession,
    consumeSkipHistory: data.consumeSkipHistory,
    setError: data.setError,
    readiness,
    running: sessionRunning,
  })
  const mutations = useSessionMutations({ data, chat })
  useSidebarShortcuts({
    onNewSession: () => mutations.newChat(),
    onToggleSidebar: () => data.toggleCollapsed(),
    onSearch: () => {
      if (data.collapsed) data.toggleCollapsed()
      data.setSearchOpen(true)
    },
    onAddWorkspace: () => {
      data.setViewMenuOpen(false)
      mutations.setProjectOpen(true)
    },
  })
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const [view, setView] = useState<SessionView>('chat')
  const [rightbarOpen, setRightbarOpen] = useState(() => {
    try {
      return localStorage.getItem('colax.hola.rightbar.v1') === '1'
    } catch {
      return false
    }
  })
  const [rightbarFile, setRightbarFile] = useState<{
    path: string
    line: number | null
    seq: number
  } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('colax.hola.rightbar.v1', rightbarOpen ? '1' : '0')
    } catch {
      // 存储不可用时仅保留本次会话状态。
    }
  }, [rightbarOpen])

  // 新建对话没有会话 id 时不展示轨迹入口，返回对话视图。
  useEffect(() => {
    if (data.selectedId === null) setView('chat')
  }, [data.selectedId])

  // 后端判定为运行中、或本地正在流式时刷新列表，拿到最新 running/error 状态。
  const anyRunning = data.sessions.some((item) => item.runtimeState === 'running')
  const wasStreaming = useRef(false)
  const loadSessions = data.load
  useEffect(() => {
    if (chat.streaming || sessionRunning || anyRunning) {
      wasStreaming.current = true
      void loadSessions()
      const timer = window.setInterval(() => {
        void loadSessions()
      }, 2500)
      return () => window.clearInterval(timer)
    }
    if (wasStreaming.current) {
      wasStreaming.current = false
      void loadSessions()
    }
    return undefined
  }, [chat.streaming, sessionRunning, anyRunning, loadSessions])

  // 后台回合结束后回读消息；本地 SSE 在切换会话时已断开。
  const wasRunning = useRef(false)
  const refreshHistory = chat.refreshHistory
  useEffect(() => {
    if (sessionRunning) {
      wasRunning.current = true
      return
    }
    if (wasRunning.current) {
      wasRunning.current = false
      refreshHistory()
    }
  }, [sessionRunning, refreshHistory])

  // 后台回合运行中：持续回读已落库的思考/工具，配合实时快照形成完整进度。
  useEffect(() => {
    if (!sessionRunning || chat.streaming) return undefined
    const timer = window.setInterval(() => {
      refreshHistory()
    }, 2500)
    return () => window.clearInterval(timer)
  }, [sessionRunning, chat.streaming, refreshHistory])

  // 从轨迹切回对话时聊天区会重新挂载，恢复到尾部。
  const scrollToBottom = chat.scrollToBottom
  useEffect(() => {
    if (view === 'chat') scrollToBottom()
  }, [view, scrollToBottom])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const listener = (event: MediaQueryListEvent): void => setMobile(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  // 本地流式与后端运行任一成立，都视为「这一轮还没结束」，避免误标已完成。
  const sessionLive = chat.streaming || sessionRunning
  // 已落库消息叠加实时增量；切换会话后即便 SSE 已断开也能继续看到流式内容。
  const threadMessages = useMemo(
    () => mergeLiveMessages(chat.messages, chat.live),
    [chat.messages, chat.live],
  )
  const conversation = useMemo(
    () => buildConversation(threadMessages, sessionLive),
    [threadMessages, sessionLive],
  )
  const conversationMarks = useMemo(() => buildConversationMarks(conversation), [conversation])
  const presentation = useMemo(() => chatPresentationOf(props.preferences), [props.preferences])
  const sessionUsage = useMemo(() => conversationUsage(conversation), [conversation])
  const activeNotice = useMemo(() => {
    for (let index = conversation.length - 1; index >= 0; index -= 1) {
      const entry = conversation[index]
      if (entry?.kind !== 'turn') continue
      for (let partIndex = entry.turn.parts.length - 1; partIndex >= 0; partIndex -= 1) {
        const part = entry.turn.parts[partIndex]
        if (part?.kind === 'notice' && part.message.notice?.status === 'running') {
          return part.message.notice.title
        }
      }
    }
    return null
  }, [conversation])
  const openFileInRightbar = (path: string, line: number | null): void => {
    setRightbarFile({ path, line, seq: Date.now() })
    setRightbarOpen(true)
  }
  const modelChoices = useMemo<ModelChoice[]>(
    () => expandModelChoices(data.providers),
    [data.providers],
  )

  /** 新会话与服务端一致：未绑定时展示默认供应商的真实模型。 */
  const defaultModelLabel = useMemo(
    () => resolveModelLabel(data.providers, null, null),
    [data.providers],
  )
  const currentModelLabel = useMemo(
    () => (data.selected === null ? '' : sessionModelView(data.selected, data.providers).combined),
    [data.providers, data.selected],
  )

  /** 当前会话的模型参数，供 Composer 的模型选择器回填。 */
  const projectLabel = useMemo(() => {
    if (data.selectedProject !== null) return data.selectedProject.name
    const pendingProject =
      chat.pendingChat?.projectId === null || chat.pendingChat?.projectId === undefined
        ? null
        : (data.projects.find((item) => item.id === chat.pendingChat?.projectId) ?? null)
    return pendingProject?.name ?? '默认工作区'
  }, [chat.pendingChat?.projectId, data.projects, data.selectedProject])

  const reasoningLabel = useMemo(() => {
    const effort = data.selected?.reasoningEffort
    if (effort === null || effort === undefined) return null
    const labels: Record<string, string> = {
      off: '推理关闭',
      low: '推理低',
      medium: '推理中',
      high: '推理高',
      max: '推理最高',
    }
    return labels[effort] ?? `推理 ${effort}`
  }, [data.selected?.reasoningEffort])

  const modelSelection = useMemo<ModelSelection>(
    () => ({
      providerKind: (data.selected?.providerKind ?? null) as ModelSelection['providerKind'],
      model: data.selected?.model ?? null,
      reasoningEffort: (data.selected?.reasoningEffort ??
        null) as ModelSelection['reasoningEffort'],
      contextWindow: data.selected?.contextWindow ?? null,
      maxOutput: data.selected?.maxOutput ?? null,
    }),
    [data.selected],
  )

  const sidebar = (
    <LeftSider
      email={props.auth.email}
      sessions={data.sessions}
      groups={data.groups}
      projects={data.projects}
      query={data.searchQuery}
      onQueryChange={data.setSearchQuery}
      searchOpen={data.searchOpen}
      onSearchOpenChange={data.setSearchOpen}
      collapsed={!mobile && data.collapsed}
      showCollapse={!mobile}
      view={data.view}
      archiveFilter={data.archiveFilter}
      onArchiveFilterChange={data.changeArchiveFilter}
      selectedId={data.selectedId}
      loading={data.loading}
      selectMode={data.selectMode}
      checked={data.checked}
      viewMenuOpen={data.viewMenuOpen}
      onViewMenuOpen={data.setViewMenuOpen}
      onViewChange={data.changeView}
      onNewChat={() => mutations.newChat()}
      onToggleCollapse={data.toggleCollapsed}
      onSelect={mutations.pickSession}
      onCheck={data.toggleCheck}
      onToggleSelectMode={() => {
        data.setSelectMode(!data.selectMode)
        data.setChecked(new Set())
        data.setViewMenuOpen(false)
      }}
      onSelectAll={() =>
        data.setChecked(
          data.checked.size === data.sessions.length
            ? new Set()
            : new Set(data.sessions.map((item) => item.id)),
        )
      }
      onNewChatInProject={(projectId) => {
        const project = data.projects.find((item) => item.id === projectId)
        if (project !== undefined) {
          mutations.newChat(project)
        }
      }}
      onDeleteChecked={() => mutations.confirmDelete([...data.checked])}
      onDeleteSession={(id) => mutations.confirmDelete([id])}
      onRenameSession={(id) => mutations.openRename(id)}
      onCopySession={(id) => mutations.copySessionId(id)}
      onArchiveSession={(id) => void mutations.archiveSession(id)}
      onUnarchiveSession={(id) => void mutations.unarchiveSession(id)}
      onRenameProject={(project) =>
        mutations.setProjectRename({ id: project.id, value: project.name })
      }
      onEditProject={(project) => mutations.setEditingProject(project)}
      onDeleteProject={(project) => mutations.confirmDeleteProject(project)}
      collapsedProjects={data.collapsedProjects}
      onToggleProject={data.toggleProjectCollapsed}
      expandedSessions={data.expandedSessions}
      onToggleSessionExpanded={data.toggleSessionExpanded}
      onCreateProject={() => {
        data.setViewMenuOpen(false)
        mutations.setProjectOpen(true)
      }}
      onOpenAssets={() => {
        data.setViewMenuOpen(false)
        mutations.setAssetsOpen(true)
        data.setSidebarOpen(false)
      }}
      onOpenSettings={() => mutations.openSettings('account')}
      onSignOut={props.onSignOut}
      onRefresh={() => void data.load()}
    />
  )

  const inspector = (
    <Inspector
      session={data.selected}
      detail={data.detail}
      projects={data.projects}
      agents={data.agents}
      onConfig={() => mutations.setConfigOpen(true)}
      onArchive={() => void mutations.toggleArchive()}
      onDelete={() => data.selected !== null && mutations.confirmDelete([data.selected.id])}
      onCopy={() => void mutations.copyId()}
      onNewChat={() => mutations.newChat()}
    />
  )

  const composer = (
    <Composer
      hero={data.selected === null}
      draft={chat.draft}
      onDraftChange={chat.setDraft}
      onComposerKey={chat.onComposerKey}
      streaming={chat.streaming}
      running={sessionRunning}
      hasSelection={data.selected !== null}
      currentModelLabel={currentModelLabel}
      defaultModelLabel={defaultModelLabel}
      modelChoices={modelChoices}
      modelSelection={modelSelection}
      readiness={readiness}
      projectLabel={projectLabel}
      reasoningLabel={reasoningLabel}
      onConfigureModel={() => mutations.openSettings('providers')}
      onConfigureProject={() => {
        if (data.selected === null) mutations.setProjectOpen(true)
        else mutations.setConfigOpen(true)
      }}
      pendingAttachments={chat.pendingAttachments}
      onRemoveAttachment={(index) => chat.removeAttachment(index)}

      onAddFiles={(files) => chat.addFiles(files)}
      onChooseModel={(next) => void data.chooseModel(next)}
      onSend={() => void chat.send()}
      onStop={() => void chat.stopGeneration()}
    />
  )

  return (
    <div className={cx('compt-Sessions', styles.root)}>
      {mobile ? (
        <Sheet open={data.sidebarOpen} onOpenChange={data.setSidebarOpen}>
          <SheetContent
            side="left"
            title="会话"
            className={styles.mobileSheet}
            bodyClassName={styles.sheetBodyFlush}
          >
            {sidebar}
          </SheetContent>
        </Sheet>
      ) : (
        <aside
          className={`${styles.aside} ${data.collapsed ? styles.asideCollapsed : styles.asideExpanded}`}
        >
          {sidebar}
        </aside>
      )}

      <main className={styles.main}>
        <div
          className={cx(styles.chrome, data.selected === null && styles.chromeBlank)}
          data-testid="session-chrome"
        >
          <SessionHeader
            mobile={mobile}
            title={data.selected?.title ?? '新对话'}
            subtitle={
              data.selected === null
                ? chat.pendingChat === null
                  ? '选择左侧历史，或直接输入开始新对话'
                  : '发送第一条消息后创建会话'
                : readiness.state === 'unconfigured'
                  ? (data.selectedProject?.name ?? '默认工作区')
                  : sessionSubtitle(
                      data.selected,
                      data.providers,
                      data.selectedProject?.name ?? null,
                    )
            }
            needsModelConfig={data.selected !== null && readiness.state === 'unconfigured'}
            selectable={data.selected !== null || data.selectedId !== null}
            archived={data.selected?.status === 'archived'}
            activityLabel={activeNotice}
            onOpenSidebar={() => data.setSidebarOpen(true)}
            onRename={() => mutations.openRename()}
            onOpenConfig={() => mutations.setConfigOpen(true)}
            onConfigureModel={() => mutations.openSettings('providers')}
            rightbarOpen={rightbarOpen}
            onToggleRightbar={() => setRightbarOpen((open) => !open)}
            onOpenInspector={() => mutations.setInspectorOpen(true)}
            onOpenSettings={() => mutations.openSettings('account')}
            onArchive={() => void mutations.toggleArchive()}
            onCopyId={() => void mutations.copyId()}
            onCopyLink={() => void mutations.copyLink()}
            onDelete={() => mutations.confirmDeleteActive()}
          />
          {data.selected !== null && <SessionViewTabs value={view} onChange={setView} />}
        </div>

        {(data.error ?? props.error) !== null && (
          <div className={styles.banner}>
            <Alert
              variant="destructive"
              onClose={() => {
                data.setError(null)
                props.onDismissError()
              }}
            >
              <div>{data.error ?? props.error}</div>
              <div className={styles.bannerActions}>
                {(readiness.state === 'unconfigured' ||
                  /配置|模型|密钥/.test(data.error ?? props.error ?? '')) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => mutations.openSettings('providers')}
                  >
                    去配置
                  </Button>
                )}
                {chat.canRetry && (
                  <Button size="sm" variant="outline" onClick={chat.retry}>
                    重试
                  </Button>
                )}
              </div>
            </Alert>
          </div>
        )}

        {data.selected === null ? (
          <EmptyStates
            mode="welcome"
            composer={composer}
            onUseSuggestion={(text) => chat.setDraft(text)}
          />
        ) : view === 'trajectory' ? (
          <TrajectoryPanel
            sessionId={data.selected.id}
            revision={chat.messages.length}
            streaming={chat.streaming}
          />
        ) : (
          <>
            <div className={styles.scrollWrap}>
              <div ref={chat.scrollRef} className={styles.scroll} onScroll={chat.onScroll}>
                {chat.historyLoading && threadMessages.length === 0 ? (
                  <div className={styles.loading}>
                    <Spinner className={styles.loadingSpinner} />
                  </div>
                ) : threadMessages.length === 0 ? (
                  <EmptyStates
                    mode="selected"
                    selectedTitle={data.selected?.title}
                    onUseSuggestion={(text) => chat.setDraft(text)}
                  />
                ) : (
                  <MessageThread
                    conversation={conversation}
                    streaming={sessionLive}
                    fallbackError={
                      data.selected?.runtimeState === 'error'
                        ? (data.selected.lastError ?? null)
                        : null
                    }
                    hasMoreHistory={chat.hasMoreHistory}
                    loadingOlder={chat.loadingOlder}
                    onLoadOlder={() => void chat.loadOlder()}
                    presentation={presentation}
                    onOpenFile={openFileInRightbar}
                    onCopyText={(text) => void copyText(text)}
                    onQuoteText={(text) => chat.setDraft(appendQuote(chat.draft, text))}
                    onRegenerate={() => void chat.regenerate()}
                  />
                )}
              </div>
              <ConversationMarks
                items={conversationMarks}
                sessionTitle={data.selected?.title ?? ''}
                scrollRef={chat.scrollRef}
              />
              {!chat.atBottom && (
                <button
                  type="button"
                  className={styles.toBottom}
                  aria-label="回到底部"
                  onClick={chat.scrollToBottom}
                >
                  <ChevronDown />
                </button>
              )}
            </div>

            <footer className={styles.composerFooter}>
              <div className={styles.composerInner}>
                {sessionUsage.totalTokens > 0 && (
                  <div className={styles.sessionStats} data-testid="session-stats">
                    <span>{sessionUsage.calls} 次模型调用</span>
                    <span>Token {formatTokenCount(sessionUsage.totalTokens)}</span>
                    {sessionUsage.outputSpeed !== null && (
                      <span>输出 {formatOutputSpeed(sessionUsage.outputSpeed)}</span>
                    )}
                    {sessionUsage.cacheRate !== null && sessionUsage.cacheReadTokens > 0 && (
                      <span>缓存命中 {Math.round(sessionUsage.cacheRate * 100)}%</span>
                    )}
                  </div>
                )}
                {composer}
              </div>
            </footer>
          </>
        )}
      </main>

      <RightSidebar
        open={rightbarOpen}
        sessionId={data.selectedId}
        request={rightbarFile}
        onClose={() => setRightbarOpen(false)}
      />

      <Sheet open={mutations.inspectorOpen} onOpenChange={mutations.setInspectorOpen}>
        <SheetContent
          side="right"
          title="会话属性"
          className={styles.inspectorSheet}
          bodyClassName={styles.sheetBodyFlush}
        >
          {inspector}
        </SheetContent>
      </Sheet>

      <SessionRenameDialog
        open={mutations.renameOpen}
        value={mutations.renameValue}
        onValueChange={mutations.setRenameValue}
        onOpenChange={(open) => {
          if (!open) mutations.closeRename()
          else mutations.setRenameOpen(true)
        }}
        onSave={() => void mutations.saveRename()}
      />

      <ProjectDialog
        open={mutations.projectOpen}
        onOpenChange={mutations.setProjectOpen}
        onSubmit={(values) => void mutations.createProject(values)}
      />

      <ProjectDialog
        open={mutations.editingProject !== null}
        initial={mutations.editingProject}
        onOpenChange={(open) => {
          if (!open) mutations.setEditingProject(null)
        }}
        onSubmit={(values) => void mutations.saveProjectEdit(values)}
      />

      <ProjectRenameDialog
        value={mutations.projectRename === null ? null : mutations.projectRename.value}
        onValueChange={(value) =>
          mutations.setProjectRename(
            mutations.projectRename === null ? null : { ...mutations.projectRename, value },
          )
        }
        onOpenChange={(open) => {
          if (!open) mutations.setProjectRename(null)
        }}
        onSave={() => void mutations.saveProjectRename()}
      />

      <AiProductsDialog
        open={mutations.aiProductsOpen}
        onOpenChange={mutations.setAiProductsOpen}
      />

      <SettingsDrawer
        open={mutations.settingsOpen}
        tab={mutations.settingsTab}
        account={props.account?.user ?? null}
        email={props.auth.email}
        preferences={props.preferences}
        onTabChange={mutations.setSettingsTab}
        onClose={() => mutations.setSettingsOpen(false)}
        onPreferencesChange={props.onPreferencesChange}
        onProviderSaved={() => mutations.setSettingsOpen(false)}
        onOpenAssets={() => {
          mutations.setSettingsOpen(false)
          mutations.setAssetsOpen(true)
        }}
        onSignOut={() => {
          mutations.setSettingsOpen(false)
          props.onSignOut()
        }}
      />

      <Sheet open={mutations.assetsOpen} onOpenChange={mutations.setAssetsOpen}>
        <SheetContent side="right" title="扩展管理" className={styles.assetsSheet}>
          <Suspense fallback={<Spinner className={styles.assetsLoading} />}>
            {mutations.assetsOpen && <Assets />}
          </Suspense>
        </SheetContent>
      </Sheet>

      <SessionConfigDialog
        open={mutations.configOpen}
        detail={data.detail}
        projects={data.projects}
        agents={data.agents}
        onOpenChange={mutations.setConfigOpen}
        onSaved={(session) => {
          data.setDetail(session)
          void data.load()
        }}
      />

      <ConfirmDialog
        open={mutations.confirm !== null}
        title={mutations.confirm?.title ?? ''}
        description={mutations.confirm?.description}
        confirmText={mutations.confirm?.confirmText}
        onOpenChange={(open) => {
          if (!open) mutations.setConfirm(null)
        }}
        onConfirm={() => void mutations.confirm?.onConfirm()}
      />
    </div>
  )
}
