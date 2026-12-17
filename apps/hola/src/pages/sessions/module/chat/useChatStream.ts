/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

import { api } from '../../../../widgets/api/api'
import { describe } from '../../../../widgets/lib/describe-error'
import type { ModelReadiness } from '../../../../widgets/lib/model-readiness'
import type {
  ChatFrame,
  ChatLiveSnapshot,
  ChatMessage,
  SessionDetail,
} from '../../../../widgets/api/interface/sessions'
import type { AttachmentDraft } from '../../interface/types'
import { appendDelta, finishStreaming, settleMessage } from '../../lib/chat-stream'
import { createSteeringQueue } from '../../lib/steering-queue'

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
  scrollRef: RefObject<HTMLDivElement>
  onScroll: () => void
  scrollToBottom: () => void
  resetConversation: () => void
  refreshHistory: () => void
  send: (textOverride?: string) => Promise<void>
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
    draft: draftApi,
  } = options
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
  const [atBottom, setAtBottom] = useState(true)
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null)
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const activeRef = useRef<{ sessionId: string; controller: AbortController } | null>(null)
  const steeringQueueRef = useRef(createSteeringQueue())
  const loadOlderRef = useRef<() => Promise<void>>(async () => undefined)

  const scrollToBottom = useCallback(() => {
    const node = scrollRef.current
    if (node === null) return
    node.scrollTop = node.scrollHeight
    stickRef.current = true
    setAtBottom(true)
  }, [])

  const onScroll = useCallback(() => {
    const node = scrollRef.current
    if (node === null) return
    // 距底部 64px 内视为跟随尾部，避免流式输出时把正在阅读的历史顶走。
    const near = node.scrollHeight - node.scrollTop - node.clientHeight < 64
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
      return
    }
    if (stickRef.current) {
      node.scrollTop = node.scrollHeight
    }
  }, [live, messages, streaming])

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
    setHasMoreHistory(false)
    setNextCursor(null)
    setLoadingOlder(false)
    scrollAnchorRef.current = null
    if (consumeSkipHistory(selectedId)) {
      // 新建会话：消息已在本地（乐观用户消息 + 流式回复），跳过一次拉取。
      setHistoryLoading(false)
      return
    }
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

  const applyFrame = (frame: ChatFrame): void => {
    // 状态帧只用于驱动轮询，不再生成第二套进度文案；运行状态由消息尾部统一展示。
    if (frame.type === 'status') {
      return
    }
    if (frame.type === 'assistant') {
      setMessages((current) =>
        settleMessage(current, 'assistant', frame.text, frame.model, frame.usage),
      )
    } else if (frame.type === 'assistant-delta') {
      setMessages((current) => appendDelta(current, 'assistant', frame.text))
    } else if (frame.type === 'reasoning') {
      setMessages((current) => settleMessage(current, 'reasoning', frame.text))
    } else if (frame.type === 'reasoning-delta') {
      setMessages((current) => appendDelta(current, 'reasoning', frame.text))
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
                  finishedAt: new Date().toISOString(),
                },
              }
            : item,
        ),
      )
    } else if (frame.type === 'stopped') {
      setStopped(true)
      setStreaming(false)
      setMessages((current) => [
        ...finishStreaming(current),
        {
          id: -Date.now() - Math.random(),
          role: 'stopped',
          text: '已停止生成',
          createdAt: new Date().toISOString(),
        },
      ])
    } else if (frame.type === 'notice') {
      setMessages((current) => [
        ...current,
        {
          id: -Date.now() - Math.random(),
          role: 'notice',
          text: frame.notice.title,
          createdAt: new Date().toISOString(),
          notice: frame.notice,
        },
      ])
    } else if (frame.type === 'error') {
      setError(frame.message)
      setStreaming(false)
      setMessages((current) => finishStreaming(current))
    } else if (frame.type === 'done') {
      setStreaming(false)
      setMessages((current) => finishStreaming(current))
    }
  }

  const send = async (textOverride?: string, queued?: { messageId: number }): Promise<void> => {
    const text = (textOverride ?? draftApi.draft).trim()
    if (readiness.state === 'unconfigured') {
      setError(readiness.message)
      return
    }
    if (text === '') return
    // 运行中提交的后续输入进入本地 steering 队列，待当前轮结束后按序发送。
    if (queued === undefined && (streaming || running)) {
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
    if (queued === undefined) draftApi.setDraft('')
    setError(null)
    setStopped(false)
    setStreaming(true)
    stickRef.current = true
    setAtBottom(true)
    setMessages((current) =>
      queued !== undefined
        ? current.map((item) => (item.id === queued.messageId ? { ...item, pending: false } : item))
        : [
            ...current,
            { id: -Date.now(), role: 'user', text, createdAt: new Date().toISOString() },
          ],
    )

    let sessionId = selectedId
    try {
      if (sessionId === null) {
        const result = await api.createSession({
          title: '新对话',
          projectId: draftTarget.projectId,
          workspaceDir: draftTarget.workspaceDir,
          attachments: draftApi.pendingAttachments.map((item) => ({
            name: item.name,
            path: item.path,
            kind: item.kind,
          })),
        })
        sessionId = result.session.id
        claimCreatedSession(result.session)
        // 新会话的选择态可能下一帧才写入；先同步 ref，避免丢掉首批流式帧。
        selectedIdRef.current = sessionId
        draftApi.setPendingChat(null)
        draftApi.replaceAttachments([])
        setDetail(result.session)
      } else if (sessionId !== null && draftApi.pendingAttachments.length > 0) {
        const existing = (detail?.attachments ?? []).map((item) => ({
          name: item.name,
          path: item.path,
          kind: item.kind,
        }))
        await api.updateSession(sessionId, {
          attachments: [...existing, ...draftApi.pendingAttachments],
        })
        draftApi.replaceAttachments([])
      }

      if (sessionId === null) {
        throw new Error('会话尚未创建')
      }
      activeRef.current = { sessionId, controller }
      await api.streamChatMessage(
        sessionId,
        text,
        (frame) => {
          if (selectedIdRef.current === sessionId) applyFrame(frame)
        },
        controller.signal,
      )
    } catch (caught) {
      if (!controller.signal.aborted) {
        setFailedPrompt(text)
        setError(describe(caught))
      }
    } finally {
      if (activeRef.current?.sessionId === sessionId) {
        activeRef.current = null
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
    try {
      await api.regenerateChatMessage(
        sessionId,
        (frame) => {
          if (selectedIdRef.current === sessionId) applyFrame(frame)
        },
        controller.signal,
      )
    } catch (caught) {
      if (!controller.signal.aborted) setError(describe(caught))
    } finally {
      if (activeRef.current?.sessionId === sessionId) activeRef.current = null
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
    send,
    stopGeneration,
    regenerate,
  }
}
