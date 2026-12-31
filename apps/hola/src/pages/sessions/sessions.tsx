/**
 * @name sessions.tsx
 * @description Hola 首页工作台：左侧会话/功能管理，中间对话，右侧属性。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { ChevronDown } from 'lucide-react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { PERMISSION_PRESETS, type PermissionPresetId } from '@common/config/permissions'
import { Sheet, SheetContent } from '@widget/ui/sheet'
import { Spinner } from '@widget/ui/spinner'
import { copyText } from '@widget/lib/clipboard'
import { cx } from '@widget/lib/cx'
import { api } from '@widget/api/api'
import type { AuthState, MeResponse } from '@widget/api/interface/auth'
import type { Preferences } from '@common/config/preferences'
import { buildConversation } from '@widget/lib/chat-turns'
import { mergeLiveMessages } from '@pages/sessions/lib/chat-stream'
import { resolveModelLabel } from '@widget/lib/model-label'
import { resolveModelReadiness } from '@widget/lib/model-readiness'
import { sessionModelView, sessionSubtitle } from '@pages/sessions/lib/session-content'
import { useSessionData } from '@pages/sessions/module/data/useSessionData'
import { useSessionChat } from '@pages/sessions/module/chat/useSessionChat'
import { useSessionMutations } from '@pages/sessions/module/mutations/useSessionMutations'
import { useSidebarShortcuts } from '@pages/sessions/module/data/useSidebarShortcuts'
import { useSessionPolling } from '@pages/sessions/module/data/useSessionPolling'
import { useWorkspaceShell } from '@pages/sessions/module/data/useWorkspaceShell'
import { SessionHeader } from '@pages/sessions/components/SessionHeader'
import { RightSidebar } from '@pages/sessions/components/RightSidebar'
import { SessionSidebar } from '@pages/sessions/components/SessionSidebar'
import { SessionDialogs } from '@pages/sessions/components/SessionDialogs'
import { SessionViewTabs } from '@pages/sessions/components/SessionViewTabs'
import { TrajectoryPanel } from '@pages/sessions/components/trajectory/TrajectoryPanel'
import { Composer, type ModelChoice } from '@pages/sessions/components/Composer'
import type { ModelSelection } from '@pages/sessions/interface/types'
import { expandModelChoices } from '@pages/sessions/lib/provider-models'
import { hasModelSelection } from '@pages/sessions/lib/model-menu'
import { MessageThread } from '@pages/sessions/components/MessageThread'
import { ConversationMarks } from '@pages/sessions/components/ConversationMarks'
import { buildConversationMarks } from '@pages/sessions/lib/conversation-marks'
import { chatPresentationOf } from '@pages/sessions/lib/chat-presentation'
import {
  conversationUsage,
  formatOutputSpeed,
  formatTokenCount,
} from '@pages/sessions/lib/turn-stats'
import { appendQuote } from '@pages/sessions/lib/quote'
import { EmptyStates } from '@pages/sessions/components/EmptyStates'
import { Inspector } from '@pages/sessions/components/Inspector'
import { ApprovalPanel } from '@pages/sessions/components/ApprovalPanel'
import { QuestionPanel } from '@pages/sessions/components/QuestionPanel'
import { GoalPanel } from '@pages/sessions/components/GoalPanel'
import { FeedbackDialog } from '@pages/sessions/components/FeedbackDialog'
import { ExportDialog } from '@pages/sessions/components/ExportDialog'
import { SceneTemplatesDialog } from '@pages/sessions/components/SceneTemplatesDialog'
import { readScene, writeScene, type SceneId } from '@pages/sessions/lib/scene'
import { useSessionFeedback } from '@pages/sessions/module/chat/useSessionFeedback'
import { useSessionSubagents } from '@pages/sessions/module/chat/useSessionSubagents'
import { useSessionJobs } from '@pages/sessions/module/chat/useSessionJobs'
import { ShortcutsDialog } from '@pages/sessions/components/ShortcutsDialog'
import type { FeedbackRating } from '@pages/sessions/lib/feedback'
import type { ChatMessage, SessionExportFormat } from '@widget/api/interface/sessions'
import { canEditMessage, normalizeEditText } from '@pages/sessions/lib/message-edit'
import styles from '@pages/sessions/sessions.module.css'

/**
 * Hola 首页工作台：左侧会话/功能管理，中间对话，右侧属性。
 * 外壳只编排状态与布局；弹层、轮询与视图偏好分别下沉到独立模块。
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
  const shell = useWorkspaceShell(data.selectedId)
  const [riskPreset, setRiskPreset] = useState<PermissionPresetId | null>(null)
  const [feedbackTarget, setFeedbackTarget] = useState<{
    rating: FeedbackRating
    messageId?: number
  } | null>(null)
  const [exportTarget, setExportTarget] = useState<{
    sessionId: string
    title: string
    format?: SessionExportFormat
  } | null>(null)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [scene, setScene] = useState<SceneId>(() => readScene())
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [editing, setEditing] = useState<{
    readonly messageId: number
    readonly text: string
    readonly submitting: boolean
  } | null>(null)
  const feedback = useSessionFeedback(data.selectedId)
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
    defaultPermission: props.preferences.defaultPermission,
    draftModel: data.draftModel,
  })
  const subagents = useSessionSubagents(data.selectedId, chat.messages.length, sessionRunning)
  const jobs = useSessionJobs(data.selectedId, chat.messages.length, sessionRunning)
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
    onOpenShortcuts: () => setShortcutsOpen(true),
  })

  const changeScene = (next: SceneId): void => {
    // 场景仅影响工作台视角与模版推荐，不切换会话，保留当前会话与草稿。
    setScene(next)
    writeScene(next)
  }

  /** 模版后端已建好会话与资产；选中并跳过冗余历史拉取后直接发送渲染后的首条提示词。 */
  const startFromTemplate = async (sessionId: string, prompt: string): Promise<void> => {
    const result = await api.getSession(sessionId)
    data.claimCreatedSession(result.session)
    chat.resetForSelect()
    await chat.sendToSession(sessionId, prompt)
  }

  const openExport = (sessionId: string, format?: SessionExportFormat): void => {
    const session =
      data.sessions.find((item) => item.id === sessionId) ??
      (data.selected?.id === sessionId ? data.selected : undefined)
    if (session === undefined) return
    setExportTarget({
      sessionId,
      title: session.title,
      ...(format === undefined ? {} : { format }),
    })
  }

  const anyRunning = data.sessions.some((item) => item.runtimeState === 'running')
  useSessionPolling({
    streaming: chat.streaming,
    sessionRunning,
    anyRunning,
    loadSessions: data.load,
    refreshHistory: chat.refreshHistory,
  })

  // 从轨迹切回对话时聊天区会重新挂载，恢复到尾部。
  const scrollToBottom = chat.scrollToBottom
  useEffect(() => {
    if (shell.view === 'chat') scrollToBottom()
  }, [shell.view, scrollToBottom])

  const planDocument = data.selected?.planDocument ?? null
  const planStatus = data.selected?.planStatus ?? null
  const setRightbarOpen = shell.setRightbarOpen
  useEffect(() => {
    if (planDocument !== null && planStatus === 'pending') {
      setRightbarOpen(true)
    }
  }, [planDocument, planStatus, setRightbarOpen])

  // 本地流式与后端运行任一成立，都视为「这一轮还没结束」，避免误标已完成。
  const sessionLive = chat.streaming || sessionRunning

  // 切换会话或开始新一轮时退出编辑态，避免把旧消息锚点发到新会话。
  useEffect(() => {
    setEditing(null)
  }, [data.selectedId])
  useEffect(() => {
    if (sessionLive) setEditing(null)
  }, [sessionLive])

  const beginEdit = (message: ChatMessage): void => {
    if (sessionLive || !canEditMessage(message)) return
    setEditing({ messageId: message.id, text: message.text, submitting: false })
  }

  const changeEdit = (text: string): void => {
    setEditing((current) => (current === null ? null : { ...current, text }))
  }

  const cancelEdit = (): void => {
    if (editing?.submitting === true) return
    setEditing(null)
  }

  const submitEdit = async (): Promise<void> => {
    if (editing === null || editing.submitting || data.selectedId === null) return
    const text = normalizeEditText(editing.text)
    if (text === null) return
    const target = editing
    setEditing({ ...target, submitting: true })
    const ok = await chat.editAndResend(data.selectedId, target.messageId, text)
    setEditing((current) => {
      if (current === null || current.messageId !== target.messageId) return current
      return ok ? null : { ...current, submitting: false }
    })
  }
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
        // 命令类 notice 已在对话流卡片里展示，不再把 `/compact` 这类内部命令名放进页头徽标。
        if (
          part?.kind === 'notice' &&
          part.message.notice?.status === 'running' &&
          part.message.notice.kind !== 'command'
        ) {
          return part.message.notice.title
        }
      }
    }
    return null
  }, [conversation])
  const modelChoices = useMemo<ModelChoice[]>(
    () => expandModelChoices(data.providers),
    [data.providers],
  )
  const composerSessions = useMemo(() => {
    const selected = data.selected
    if (selected === null || data.sessions.some((item) => item.id === selected.id)) {
      return data.sessions
    }
    return [selected, ...data.sessions]
  }, [data.selected, data.sessions])

  /** 新会话与服务端一致：未绑定时展示默认供应商的真实模型。 */
  const defaultModelLabel = useMemo(
    () => resolveModelLabel(data.providers, null, null),
    [data.providers],
  )
  const currentModelLabel = useMemo(
    () =>
      data.selected === null
        ? resolveModelLabel(data.providers, data.draftModel.providerKind, data.draftModel.model)
        : sessionModelView(data.selected, data.providers).combined,
    [data.providers, data.draftModel, data.selected],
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
    const effort =
      data.selected === null ? data.draftModel.reasoningEffort : data.selected.reasoningEffort
    if (effort === null || effort === undefined) return null
    const labels: Record<string, string> = {
      off: '推理关闭',
      low: '推理低',
      medium: '推理中',
      high: '推理高',
      max: '推理最高',
    }
    return labels[effort] ?? `推理 ${effort}`
  }, [data.draftModel.reasoningEffort, data.selected])

  const modelSelection = useMemo<ModelSelection>(
    () =>
      data.selected === null
        ? data.draftModel
        : {
            providerKind: (data.selected.providerKind ?? null) as ModelSelection['providerKind'],
            model: data.selected.model ?? null,
            reasoningEffort: (data.selected.reasoningEffort ??
              null) as ModelSelection['reasoningEffort'],
            contextWindow: data.selected.contextWindow ?? null,
            maxOutput: data.selected.maxOutput ?? null,
          },
    [data.draftModel, data.selected],
  )

  const currentPermission = data.selected?.permissionPreset ?? props.preferences.defaultPermission
  const inspector = (
    <Inspector
      session={data.selected}
      detail={data.detail}
      projects={data.projects}
      agents={data.agents}
      permission={currentPermission}
      subagents={subagents}
      jobs={jobs}
      onNewChat={() => mutations.newChat()}
    />
  )

  const applyPermission = (preset: PermissionPresetId): void => {
    if (data.selectedId === null) {
      props.onPreferencesChange({ ...props.preferences, defaultPermission: preset })
      return
    }
    void data.choosePermission(preset)
  }
  const requestPermission = (preset: PermissionPresetId): void => {
    const definition = PERMISSION_PRESETS.find((item) => item.id === preset)
    if (definition?.risk === true) {
      setRiskPreset(preset)
      return
    }
    applyPermission(preset)
  }

  const composer = (
    <Composer
      hero={data.selected === null}
      sessionId={data.selectedId}
      sessions={composerSessions}
      draft={chat.draft}
      onDraftChange={chat.setDraft}
      onComposerKey={chat.onComposerKey}
      streaming={chat.streaming}
      running={sessionRunning}
      hasSelection={data.selected !== null || hasModelSelection(data.draftModel)}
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
      permission={currentPermission}
      onChoosePermission={requestPermission}
      planMode={data.selected?.planMode === true}
      onExitPlanMode={() => void data.setPlanMode(false)}
      onOpenFeedback={() => setFeedbackTarget({ rating: 'like' })}
      onOpenExport={(format) => {
        if (data.selected !== null) openExport(data.selected.id, format)
      }}
      onRunCommand={(line) => void chat.send(line)}
      onSend={() => void chat.send()}
      onStop={() => void chat.stopGeneration()}
    />
  )

  const activeApproval = chat.approvals[0] ?? null
  const goal =
    data.selected?.goalText !== null && data.selected?.goalText !== undefined
      ? {
          text: data.selected.goalText,
          status: data.selected.goalStatus ?? ('active' as const),
        }
      : null
  const composerSlot =
    activeApproval === null ? (
      <>
        {goal !== null && (
          <GoalPanel
            key={data.selectedId ?? 'none'}
            goal={goal}
            onSave={data.saveGoal}
            onSetStatus={data.setGoalStatus}
            onClear={data.clearGoal}
          />
        )}
        {chat.questions.map((question) => (
          <QuestionPanel
            key={question.id}
            question={question}
            onAnswer={chat.answerQuestion}
            onHold={chat.holdQuestion}
          />
        ))}
        {composer}
      </>
    ) : (
      <ApprovalPanel
        approval={activeApproval}
        pendingCount={chat.approvals.length}
        onDecide={chat.decideApproval}
      />
    )

  return (
    <div className={cx('compt-Sessions', styles.root)}>
      {shell.mobile ? (
        <Sheet open={data.sidebarOpen} onOpenChange={data.setSidebarOpen}>
          <SheetContent
            side="left"
            title="会话"
            className={styles.mobileSheet}
            bodyClassName={styles.sheetBodyFlush}
          >
            <SessionSidebar
              authEmail={props.auth.email}
              scene={scene}
              onSceneChange={changeScene}
              onOpenTemplates={() => setTemplatesOpen(true)}
              data={data}
              mutations={mutations}
              mobile={shell.mobile}
              onSignOut={props.onSignOut}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              onExportSession={(id) => openExport(id)}
            />
          </SheetContent>
        </Sheet>
      ) : (
        <aside
          className={`${styles.aside} ${data.collapsed ? styles.asideCollapsed : styles.asideExpanded}`}
        >
          <SessionSidebar
            authEmail={props.auth.email}
            scene={scene}
            onSceneChange={changeScene}
            onOpenTemplates={() => setTemplatesOpen(true)}
            data={data}
            mutations={mutations}
            mobile={shell.mobile}
            onSignOut={props.onSignOut}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onExportSession={(id) => openExport(id)}
          />
        </aside>
      )}

      <main className={styles.main}>
        <div
          className={cx(styles.chrome, data.selected === null && styles.chromeBlank)}
          data-testid="session-chrome"
        >
          <SessionHeader
            mobile={shell.mobile}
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
            inspectorOpen={mutations.inspectorOpen}
            onToggleInspector={() => mutations.setInspectorOpen(!mutations.inspectorOpen)}
            rightbarOpen={shell.rightbarOpen}
            onToggleRightbar={() => shell.setRightbarOpen((open) => !open)}
          />
          {data.selected !== null && (
            <SessionViewTabs value={shell.view} onChange={shell.setView} />
          )}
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
            composer={composerSlot}
            onUseSuggestion={(text) => chat.setDraft(text)}
            onOpenTemplates={() => setTemplatesOpen(true)}
          />
        ) : shell.view === 'trajectory' ? (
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
                    sessionId={data.selectedId}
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
                    onOpenFile={shell.openFileInRightbar}
                    onCopyText={(text) => void copyText(text)}
                    onQuoteText={(text) => chat.setDraft(appendQuote(chat.draft, text))}
                    onRegenerate={() => void chat.regenerate()}
                    onContinue={() =>
                      void chat.send('请继续完成刚才的任务；如果已经完成，请直接输出最终结果。')
                    }
                    canEdit={!sessionLive}
                    editingMessage={editing}
                    onEditUser={beginEdit}
                    onEditChange={changeEdit}
                    onEditCancel={cancelEdit}
                    onEditSubmit={() => void submitEdit()}
                    onFeedback={(rating, messageId) => setFeedbackTarget({ rating, messageId })}
                    feedbackFor={feedback.ratingFor}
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
                {composerSlot}
              </div>
            </footer>
          </>
        )}
      </main>

      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      <SceneTemplatesDialog
        open={templatesOpen}
        scene={scene}
        onOpenChange={setTemplatesOpen}
        onStart={startFromTemplate}
      />

      <RightSidebar
        open={shell.rightbarOpen}
        sessionId={data.selectedId}
        request={shell.rightbarFile}
        plan={
          data.selected?.planDocument !== null &&
          data.selected?.planDocument !== undefined &&
          data.selected.planDocument !== ''
            ? {
                document: data.selected.planDocument,
                status: data.selected.planStatus ?? null,
              }
            : null
        }
        onPlanDecision={(decision) => void data.decidePlan(decision)}
        onClose={() => shell.setRightbarOpen(false)}
      />

      <SessionDialogs
        account={props.account?.user ?? null}
        authEmail={props.auth.email}
        preferences={props.preferences}
        onPreferencesChange={props.onPreferencesChange}
        onSignOut={props.onSignOut}
        inspector={inspector}
        data={data}
        mutations={mutations}
      />

      <FeedbackDialog
        open={feedbackTarget !== null}
        initialRating={feedbackTarget?.rating ?? 'like'}
        messageId={feedbackTarget?.messageId}
        onOpenChange={(open) => {
          if (!open) setFeedbackTarget(null)
        }}
        onSubmit={async (input) => {
          await feedback.submitFeedback(input)
        }}
      />

      {exportTarget !== null && (
        <ExportDialog
          key={`${exportTarget.sessionId}-${exportTarget.format ?? 'markdown'}`}
          sessionId={exportTarget.sessionId}
          title={exportTarget.title}
          {...(exportTarget.format === undefined ? {} : { initialFormat: exportTarget.format })}
          onClose={() => setExportTarget(null)}
        />
      )}

      <ConfirmDialog
        open={riskPreset !== null}
        title="确认启用完全访问权限"
        description="完全访问允许代理执行命令并访问工作区外资源，请确认仅在可信会话中使用。"
        confirmText="仍然启用"
        onOpenChange={(open) => {
          if (!open) setRiskPreset(null)
        }}
        onConfirm={() => {
          const preset = riskPreset
          setRiskPreset(null)
          if (preset !== null) applyPermission(preset)
        }}
      />
    </div>
  )
}
