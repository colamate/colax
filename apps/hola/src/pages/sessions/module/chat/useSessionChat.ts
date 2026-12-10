/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'

import { api } from '../../../../widgets/api/api'
import { describe } from '../../../../widgets/lib/describe-error'
import type {
  ChatFrame,
  ChatMessage,
  SessionDetail,
} from '../../../../widgets/api/interface/sessions'
import type { AttachmentDraft } from '../../interface/types'

/**
 * 会话聊天状态机：消息流、草稿、附件、流式发送/停止/重新生成。
 * 新建会话的落库与本地预插入通过 `claimCreatedSession` 回调衔接数据层。
 */
export function useSessionChat(options: {
  selectedId: string | null
  detail: SessionDetail | null
  load: () => Promise<void>
  setDetail: (detail: SessionDetail | null) => void
  claimCreatedSession: (session: SessionDetail) => void
  consumeSkipHistory: (id: string) => boolean
  setError: (error: string | null) => void
}): {
  messages: ChatMessage[]
  draft: string
  setDraft: (draft: string) => void
  pendingChat: { projectId: string | null; workspaceDir: string | null } | null
  pendingAttachments: AttachmentDraft[]
  stopped: boolean
  streaming: boolean
  activity: string | null
  historyLoading: boolean
  atBottom: boolean
  scrollRef: RefObject<HTMLDivElement>
  onScroll: () => void
  scrollToBottom: () => void
  startDraft: (projectId: string | null, workspaceDir: string | null) => void
  resetForSelect: () => void
  send: (textOverride?: string) => Promise<void>
  stopGeneration: () => Promise<void>
  regenerate: () => Promise<void>
  addFiles: (files: FileList | null) => void
  removeAttachment: (index: number) => void
  onComposerKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void
} {
  const { selectedId, detail, load, setDetail, claimCreatedSession, consumeSkipHistory, setError } =
    options
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [pendingChat, setPendingChat] = useState<{
    projectId: string | null
    workspaceDir: string | null
  } | null>(null)
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentDraft[]>([])
  const [stopped, setStopped] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [activity, setActivity] = useState<string | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const messageSeq = useRef(0)
  const stickRef = useRef(true)
  const [atBottom, setAtBottom] = useState(true)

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
  }, [])

  useEffect(() => {
    if (stickRef.current) {
      const node = scrollRef.current
      if (node !== null) node.scrollTop = node.scrollHeight
    }
  }, [messages, streaming, activity])

  useEffect(() => {
    if (selectedId === null) {
      setMessages([])
      setHistoryLoading(false)
      stickRef.current = true
      setAtBottom(true)
      return
    }
    if (consumeSkipHistory(selectedId)) {
      // 新建会话：消息已在本地（乐观用户消息 + 流式回复），跳过一次拉取。
      setHistoryLoading(false)
      return
    }
    const token = ++messageSeq.current
    setHistoryLoading(true)
    setError(null)
    api
      .listChatMessages(selectedId)
      .then((history) => {
        if (token === messageSeq.current) {
          setMessages(history.messages)
        }
      })
      .catch((caught: unknown) => {
        if (token === messageSeq.current) {
          setError(describe(caught))
        }
      })
      .finally(() => {
        if (token === messageSeq.current) {
          setHistoryLoading(false)
        }
      })
  }, [selectedId, consumeSkipHistory, setError])

  /** 新对话草稿：不落库，首次发送时才创建会话，避免误点产生空记录。 */
  const startDraft = (projectId: string | null, workspaceDir: string | null): void => {
    stickRef.current = true
    setAtBottom(true)
    setPendingChat({ projectId, workspaceDir })
    setPendingAttachments([])
    setMessages([])
    setDraft('')
    setStopped(false)
    setError(null)
  }

  /** 切换会话时清空聊天区，等待历史拉取。 */
  const resetForSelect = (): void => {
    stickRef.current = true
    setAtBottom(true)
    setPendingChat(null)
    setPendingAttachments([])
    setMessages([])
    setDraft('')
    setStopped(false)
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
                  finishedAt: new Date().toISOString(),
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
    stickRef.current = true
    setAtBottom(true)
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
        claimCreatedSession(result.session)
        setPendingChat(null)
        setPendingAttachments([])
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
      setError(describe(caught))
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

  /** 移除待发送附件。 */
  const removeAttachment = (index: number): void => {
    setPendingAttachments((current) => current.filter((_, i) => i !== index))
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

  return {
    messages,
    draft,
    setDraft,
    pendingChat,
    pendingAttachments,
    stopped,
    streaming,
    activity,
    historyLoading,
    atBottom,
    scrollRef,
    onScroll,
    scrollToBottom,
    startDraft,
    resetForSelect,
    send,
    stopGeneration,
    regenerate,
    addFiles,
    removeAttachment,
    onComposerKey,
  }
}
