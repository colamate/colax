/**
 * @name useChatStream.ts
 * @description 草稿域句柄：流层只读文本与目标、按需清空，不拥有草稿状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

import { api } from '@widget/api/api'
import { describe } from '@widget/lib/describe-error'
import type { ModelReadiness } from '@widget/lib/model-readiness'
import type {
  ApprovalDecision,
  ApprovalRequestInfo,
  ChatAttachment,
  ChatLiveSnapshot,
  ChatMessage,
  PendingQuestionInfo,
  QuestionAnswer,
  SessionDetail,
} from '@widget/api/interface/sessions'
import type { PermissionPresetId } from '@common/config/permissions'
import type { AttachmentDraft, ModelSelection } from '@pages/sessions/interface/types'
import { newSessionModelDraft } from '@pages/sessions/lib/model-menu'
import { finishStreaming } from '@pages/sessions/lib/chat-stream'
import { isNearBottom, isProgrammaticScroll } from '@pages/sessions/lib/chat-scroll'
import { normalizeEditText } from '@pages/sessions/lib/message-edit'
import { createSteeringQueue } from '@pages/sessions/lib/steering-queue'
import { applyChatFrame } from '@pages/sessions/module/chat/chat-frame'
import { useChatApprovals } from '@pages/sessions/module/chat/useChatApprovals'
import { useChatQuestions } from '@pages/sessions/module/chat/useChatQuestions'
import { uploadPendingAttachments } from '@pages/sessions/module/chat/upload-attachments'

/** 草稿域句柄：流层只读文本与目标、按需清空，不拥有草稿状态。 */
export interface ChatDraftHandle {
  readonly draft: string
  setDraft: (draft: string) => void
  readonly pendingChat: { projectId: string | null; workspaceDir: string | null } | null
  setPendingChat: (target: { projectId: string | null; workspaceDir: string | null } | null) => void
  readonly pendingAttachments: AttachmentDraft[]
  replaceAttachments: (attachments: AttachmentDraft[]) => void
}

/**
 * 流域：消息列表、流式状态、滚动跟随、历史拉取与发送/停止/重生成。
 * 草稿的读写经 `draft` 句柄，不直接持有草稿 state。
 */
export function useChatStream(options: {
  selectedId: string | null
  detail: SessionDetail | null
  load: () => Promise<void>
  setDetail: (detail: SessionDetail | null) => void
  claimCreatedSession: (session: SessionDetail) => void
  consumeSkipHistory: (id: string) => boolean
  setError: (error: string | null) => void
  readiness: ModelReadiness
  /** 后端判定该会话正在运行（可能来自其他标签页或已断开的 SSE）。 */
  running: boolean
  /** 新建会话时写入的默认权限预设。 */
  defaultPermission: PermissionPresetId
  /** 新建会话草稿态已选择的模型参数；首次发送创建会话时写入。 */
  draftModel: ModelSelection
  draft: ChatDraftHandle
}): {
  messages: ChatMessage[]
  /** SSE 断开后由轮询得到的实时进度；本地流式时为 null。 */
  live: ChatLiveSnapshot | null
  stopped: boolean
  streaming: boolean
  canRetry: boolean
  retry: () => void
  historyLoading: boolean
  hasMoreHistory: boolean
  loadingOlder: boolean
  loadOlder: () => Promise<void>
  atBottom: boolean
  scrollRef: RefObject<HTMLDivElement | null>
  onScroll: () => void
  scrollToBottom: () => void
  resetConversation: () => void
  refreshHistory: () => void
  approvals: readonly ApprovalRequestInfo[]
  decideApproval: (approvalId: string, decision: ApprovalDecision) => Promise<void>
  questions: readonly PendingQuestionInfo[]
  answerQuestion: (questionId: string, answers: readonly QuestionAnswer[]) => Promise<void>
  holdQuestion: (questionId: string) => Promise<void>
  send: (
    textOverride?: string,
    queued?: { messageId: number },
    sendOptions?: { targetSessionId?: string; preserveDraft?: boolean; skipAttachments?: boolean },
  ) => Promise<void>
  /** 以指定用户消息为锚点创建分支会话，并在分支中发送编辑后的文本。 */
  editAndResend: (sourceId: string, beforeEventId: number, textOverride: string) => Promise<boolean>
  stopGeneration: () => Promise<void>
  regenerate: () => Promise<void>
} {
  const {
    selectedId,
    detail,
    load,
    setDetail,
    claimCreatedSession,
    consumeSkipHistory,
    setError,
    readiness,
    running,
    defaultPermission,
    draftModel,
    draft: draftApi,
  } = options
  const draftModelRef = useRef(draftModel)
  draftModelRef.current = draftModel
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [live, setLive] = useState<ChatLiveSnapshot | null>(null)
  const [stopped, setStopped] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)
  const [nextCursor, setNextCursor] = useState<number | null>(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  /** 前插更早消息前记录滚动高度，绘制后按差值恢复阅读位置。 */
  const scrollAnchorRef = useRef<{ height: number; top: number } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const messageSeq = useRef(0)
  const stickRef = useRef(true)
  const expectedScrollTopRef = useRef<number | null>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null)
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const activeRef = useRef<{ sessionId: string; controller: AbortController } | null>(null)
  const steeringQueueRef = useRef(createSteeringQueue())
  const loadOlderRef = useRef<() => Promise<void>>(async () => undefined)
  const approvals = useChatApprovals(selectedId, running)
  const questions = useChatQuestions(selectedId, running)

  const scrollToBottom = useCallback(() => {
    const node = scrollRef.current
    if (node === null) return
    node.scrollTop = node.scrollHeight
    expectedScrollTopRef.current = node.scrollTop
    stickRef.current = true
    setAtBottom(true)
  }, [])

  const onScroll = useCallback(() => {
    const node = scrollRef.current
    if (node === null) return
    const expected = expectedScrollTopRef.current
    expectedScrollTopRef.current = null
    // 自动贴底触发的 scroll 事件可能在内容继续长高后才到达，不能把它误判成用户上滚。
    if (isProgrammaticScroll(node.scrollTop, expected)) {
      stickRef.current = true
      setAtBottom(true)
      return
    }
    // 距底部 64px 内视为跟随尾部，避免流式输出时把正在阅读的历史顶走。
    const near = isNearBottom(node)
    stickRef.current = near
    setAtBottom(near)
    // 滚到顶部附近自动拉取更早历史；进行中的请求由 loadOlder 内部去重。
    if (node.scrollTop < 80) void loadOlderRef.current()
  }, [])

  // 绘制前贴住尾部：后台运行时的 live 快照更新与本地增量都走同一套跟随，
  // 避免内容先长高、下一帧再滚动导致「正在处理」上下跳动。
  useLayoutEffect(() => {
    const node = scrollRef.current
    if (node === null) return
    const anchor = scrollAnchorRef.current
    if (anchor !== null) {
      scrollAnchorRef.current = null
      node.scrollTop = anchor.top + (node.scrollHeight - anchor.height)
      expectedScrollTopRef.current = null
      return
    }
    if (stickRef.current) {
      node.scrollTop = node.scrollHeight
      expectedScrollTopRef.current = node.scrollTop
      setAtBottom(true)
    }
  }, [live, messages, streaming])

  // 桌面端窗口缩放、输入区增高或消息内容异步撑高时不产生 scroll 事件，
  // 用 ResizeObserver 在仍跟随尾部时重新贴底，避免最新输出被输入区遮住。
  useEffect(() => {
    const node = scrollRef.current
    if (node === null || typeof ResizeObserver === 'undefined') return undefined
    const follow = (): void => {
      if (stickRef.current) scrollToBottom()
    }
    const viewportObserver = new ResizeObserver(follow)
    viewportObserver.observe(node)
    const contentObserver = new ResizeObserver(follow)
    let observedContent: Element | null = null
    const observeContent = (): void => {
      const content = node.firstElementChild
      if (content === observedContent) return
      if (observedContent !== null) contentObserver.unobserve(observedContent)
      observedContent = content
      if (content !== null) contentObserver.observe(content)
    }
    observeContent()
    const mutations = new MutationObserver(() => {
      observeContent()
      follow()
    })
    mutations.observe(node, { childList: true })
    return () => {
      viewportObserver.disconnect()
      contentObserver.disconnect()
      mutations.disconnect()
    }
  }, [scrollToBottom])

  const loadHistory = useCallback(
    async (id: string): Promise<void> => {
      const token = ++messageSeq.current
      setHistoryLoading(true)
      setError(null)
      try {
        const history = await api.listChatMessages(id)
        if (token === messageSeq.current) {
          setMessages(history.messages)
          setHasMoreHistory(history.hasMore)
          setNextCursor(history.nextCursor)
        }
      } catch (caught: unknown) {
        if (token === messageSeq.current) {
          setError(describe(caught))
        }
      } finally {
        if (token === messageSeq.current) {
          setHistoryLoading(false)
        }
      }
    },
    [setError],
  )

  const refreshHistory = useCallback((): void => {
    if (selectedId !== null) {
      void loadHistory(selectedId)
    }
  }, [loadHistory, selectedId])

  const loadOlder = useCallback(async (): Promise<void> => {
    if (selectedId === null || nextCursor === null || loadingOlder || !hasMoreHistory) {
      return
    }
    const node = scrollRef.current
    if (node !== null) {
      scrollAnchorRef.current = { height: node.scrollHeight, top: node.scrollTop }
    }
    const sessionId = selectedId
    setLoadingOlder(true)
    try {
      const page = await api.listChatMessages(sessionId, { before: nextCursor })
      if (selectedIdRef.current !== sessionId) return
      setMessages((current) => [...page.messages, ...current])
      setHasMoreHistory(page.hasMore)
      setNextCursor(page.nextCursor)
    } catch (caught: unknown) {
      scrollAnchorRef.current = null
      setError(describe(caught))
    } finally {
      setLoadingOlder(false)
    }
  }, [selectedId, nextCursor, loadingOlder, hasMoreHistory, setError])
  loadOlderRef.current = loadOlder

  useEffect(() => {
    steeringQueueRef.current.clear()
    if (selectedId === null) {
      setMessages([])
      setHistoryLoading(false)
      setHasMoreHistory(false)
      setNextCursor(null)
      setLoadingOlder(false)
      scrollAnchorRef.current = null
      stickRef.current = true
      setAtBottom(true)
      return
    }
    scrollAnchorRef.current = null
    if (consumeSkipHistory(selectedId)) {
      // 新建会话或编辑分支：消息已在本地（乐观用户消息或预取的分支历史），
      // 保留分支预取的分页游标，跳过一次拉取。
      setHistoryLoading(false)
      return
    }
    setHasMoreHistory(false)
    setNextCursor(null)
    setLoadingOlder(false)
    void loadHistory(selectedId)
  }, [selectedId, consumeSkipHistory, loadHistory])

  // 切换会话时停止读取上一会话的 SSE；后台 dsh 回合继续，列表会用 running 标识。
  useEffect(() => {
    const active = activeRef.current
    if (active !== null && active.sessionId !== selectedId) {
      active.controller.abort()
      activeRef.current = null
      setStreaming(false)
      setMessages((current) => finishStreaming(current))
    }
  }, [selectedId])

  // SSE 已断开但回合仍在跑：轮询实时快照，让思考/正文/工具进度继续可见。
  useEffect(() => {
    if (selectedId === null || !running || streaming) {
      setLive(null)
      return undefined
    }
    let cancelled = false
    const tick = (): void => {
      void api
        .getChatLive(selectedId)
        .then((result) => {
          if (!cancelled) setLive(result.live)
        })
        .catch(() => undefined)
    }
    tick()
    const timer = window.setInterval(tick, 1500)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [selectedId, running, streaming])

  /** 清空当前轮次状态（切换会话/新对话时由外壳调用）。 */
  const resetConversation = useCallback(() => {
    steeringQueueRef.current.clear()
    stickRef.current = true
    setAtBottom(true)
    setMessages([])
    setStopped(false)
  }, [])

  const applyFrame = (frame: Parameters<typeof applyChatFrame>[0]): void => {
    if (frame.type === 'approval-requested' || frame.type === 'approval-resolved') {
      approvals.handleFrame(frame)
      return
    }
    if (
      frame.type === 'question-requested' ||
      frame.type === 'question-updated' ||
      frame.type === 'question-expired' ||
      frame.type === 'question-resolved'
    ) {
      questions.handleFrame(frame)
      return
    }
    applyChatFrame(frame, { setMessages, setError, setStreaming, setStopped })
  }

  const send = async (
    textOverride?: string,
    queued?: { messageId: number },
    sendOptions?: { targetSessionId?: string; preserveDraft?: boolean; skipAttachments?: boolean },
  ): Promise<void> => {
    const text = (textOverride ?? draftApi.draft).trim()
    // 指定目标会话时同步 ref：React 状态尚未重渲染，避免首帧被判为旧会话而丢弃。
    if (sendOptions?.targetSessionId !== undefined) {
      selectedIdRef.current = sendOptions.targetSessionId
    }
    if (readiness.state === 'unconfigured') {
      setError(readiness.message)
      return
    }
    if (text === '') return
    // 运行中提交的后续输入进入本地 steering 队列，待当前轮结束后按序发送。
    if (
      queued === undefined &&
      sendOptions?.targetSessionId === undefined &&
      (streaming || running)
    ) {
      const messageId = -Date.now() - Math.random()
      steeringQueueRef.current.enqueue(text, messageId)
      draftApi.setDraft('')
      setMessages((current) => [
        ...current,
        {
          id: messageId,
          role: 'user',
          text,
          createdAt: new Date().toISOString(),
          pending: true,
        },
      ])
      return
    }
    setFailedPrompt(null)
    const controller = new AbortController()
    const draftTarget = draftApi.pendingChat ?? { projectId: null, workspaceDir: null }
    if (queued === undefined && sendOptions?.preserveDraft !== true) draftApi.setDraft('')
    setError(null)
    setStopped(false)
    setStreaming(true)
    stickRef.current = true
    setAtBottom(true)
    const skipAttachments = sendOptions?.skipAttachments === true
    const localAttachments: ChatAttachment[] = skipAttachments
      ? []
      : draftApi.pendingAttachments.map((item) => ({
          name: item.name,
          kind: item.kind,
          ...(item.size === undefined ? {} : { size: item.size }),
          ...(item.previewUrl === undefined ? {} : { previewUrl: item.previewUrl }),
        }))
    setMessages((current) =>
      queued !== undefined
        ? current.map((item) => (item.id === queued.messageId ? { ...item, pending: false } : item))
        : [
            ...current,
            {
              id: -Date.now(),
              role: 'user',
              text,
              createdAt: new Date().toISOString(),
              ...(localAttachments.length === 0 ? {} : { attachments: localAttachments }),
            },
          ],
    )

    let sessionId = sendOptions?.targetSessionId ?? selectedIdRef.current
    let streamCompleted = false
    try {
      if (sessionId === null) {
        const result = await api.createSession({
          title: '新对话',
          projectId: draftTarget.projectId,
          workspaceDir: draftTarget.workspaceDir,
          permissionPreset: defaultPermission,
          ...newSessionModelDraft(draftModelRef.current),
        })
        sessionId = result.session.id
        claimCreatedSession(result.session)
        // 新会话的选择态可能下一帧才写入；先同步 ref，避免丢掉首批流式帧。
        selectedIdRef.current = sessionId
        draftApi.setPendingChat(null)
        setDetail(result.session)
      }

      if (sessionId === null) {
        throw new Error('会话尚未创建')
      }
      let attachmentRefs: ChatAttachment[] = []
      if (!skipAttachments && draftApi.pendingAttachments.length > 0) {
        const uploaded = await uploadPendingAttachments(sessionId, draftApi.pendingAttachments)
        const existing = (detail?.attachments ?? []).map((item) => ({
          name: item.name,
          path: item.path,
          kind: item.kind,
          ...(item.size === null ? {} : { size: item.size }),
        }))
        const updated = await api.updateSession(sessionId, {
          attachments: [
            ...existing,
            ...uploaded.map((item) => ({
              name: item.name,
              path: `file:${item.fileId ?? ''}`,
              kind: item.kind,
              ...(item.size === undefined ? {} : { size: item.size }),
            })),
          ],
        })
        setDetail(updated.session)
        draftApi.replaceAttachments([])
        attachmentRefs = uploaded
      }
      activeRef.current = { sessionId, controller }
      await api.streamChatMessage(
        sessionId,
        text,
        (frame) => {
          if (selectedIdRef.current === sessionId) applyFrame(frame)
        },
        controller.signal,
        attachmentRefs,
      )
      streamCompleted = true
    } catch (caught) {
      if (!controller.signal.aborted) {
        setFailedPrompt(text)
        setError(describe(caught))
      }
    } finally {
      if (activeRef.current?.sessionId === sessionId) {
        activeRef.current = null
      }
      // 先回读落库事件拿到稳定的消息 id，再结束流式态，保证反馈等按消息 id 的功能可用。
      if (streamCompleted && sessionId !== null && selectedIdRef.current === sessionId) {
        await loadHistory(sessionId)
      }
      setStreaming(false)
      setMessages((current) => finishStreaming(current))
      void load()
      if (sessionId !== null && selectedIdRef.current === sessionId) {
        void api
          .getSession(sessionId)
          .then((result) => setDetail(result.session))
          .catch(() => undefined)
      }
      if (selectedIdRef.current === sessionId) {
        const next = steeringQueueRef.current.dequeue()
        if (next !== undefined) {
          void send(next.text, { messageId: next.messageId })
        }
      }
    }
  }

  /**
   * 编辑重发：先以源消息为锚点创建分支并预取其历史，再切到分支流式发送新文本。
   * 分支创建/历史预取失败时保留编辑态并把错误写入会话横幅；流式失败由 send 统一收口。
   *
   * @param sourceId 源会话 id
   * @param beforeEventId 目标用户消息事件 id
   * @param textOverride 编辑后的文本
   * @returns 分支是否已创建并开始发送
   */
  const editAndResend = async (
    sourceId: string,
    beforeEventId: number,
    textOverride: string,
  ): Promise<boolean> => {
    const text = normalizeEditText(textOverride)
    if (text === null || streaming || running) return false
    if (selectedIdRef.current !== sourceId) return false
    if (readiness.state === 'unconfigured') {
      setError(readiness.message)
      return false
    }
    let branch: SessionDetail
    let history: Awaited<ReturnType<typeof api.listChatMessages>>
    try {
      const branched = await api.branchSession(sourceId, beforeEventId)
      branch = branched.session
      history = await api.listChatMessages(branch.id)
    } catch (caught: unknown) {
      setError(describe(caught))
      return false
    }
    // 让仍在途的源会话历史请求失效，避免返回后覆盖分支消息。
    messageSeq.current += 1
    steeringQueueRef.current.clear()
    setFailedPrompt(null)
    setError(null)
    setStopped(false)
    setLive(null)
    setMessages(history.messages)
    setHasMoreHistory(history.hasMore)
    setNextCursor(history.nextCursor)
    setHistoryLoading(false)
    setLoadingOlder(false)
    scrollAnchorRef.current = null
    selectedIdRef.current = branch.id
    claimCreatedSession(branch)
    void send(text, undefined, {
      targetSessionId: branch.id,
      preserveDraft: true,
      skipAttachments: true,
    })
    return true
  }

  const stopGeneration = async (): Promise<void> => {
    if (selectedId === null) {
      return
    }
    try {
      await api.stopChat(selectedId)
      // 本地 SSE 可能已因切换会话被关闭；主动收口并回读持久事件。
      if (activeRef.current === null) {
        setStreaming(false)
        void loadHistory(selectedId)
        void load()
      }
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const regenerate = async (): Promise<void> => {
    if (selectedId === null || streaming || running) {
      return
    }
    if (readiness.state === 'unconfigured') {
      setError(readiness.message)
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
    const controller = new AbortController()
    const sessionId = selectedId
    setStopped(false)
    setError(null)
    setStreaming(true)
    activeRef.current = { sessionId, controller }
    let streamCompleted = false
    try {
      await api.regenerateChatMessage(
        sessionId,
        (frame) => {
          if (selectedIdRef.current === sessionId) applyFrame(frame)
        },
        controller.signal,
      )
      streamCompleted = true
    } catch (caught) {
      if (!controller.signal.aborted) setError(describe(caught))
    } finally {
      if (activeRef.current?.sessionId === sessionId) activeRef.current = null
      if (streamCompleted && selectedIdRef.current === sessionId) {
        await loadHistory(sessionId)
      }
      setStreaming(false)
      setMessages((current) => finishStreaming(current))
      void load()
    }
  }

  const retry = (): void => {
    if (failedPrompt !== null && !streaming) {
      void send(failedPrompt)
    }
  }

  return {
    messages,
    live,
    stopped,
    streaming,
    canRetry: failedPrompt !== null && !streaming,
    retry,
    historyLoading,
    hasMoreHistory,
    loadingOlder,
    loadOlder,
    atBottom,
    scrollRef,
    onScroll,
    scrollToBottom,
    resetConversation,
    refreshHistory,
    approvals: approvals.approvals,
    decideApproval: approvals.decideApproval,
    questions: questions.questions,
    answerQuestion: questions.answerQuestion,
    holdQuestion: questions.holdQuestion,
    send,
    editAndResend,
    stopGeneration,
    regenerate,
  }
}
