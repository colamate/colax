/**
 * @name useSessionChat.ts
 * @description 历史召回的进行态：展示中下标 -1 表示未在浏览。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useRef, type KeyboardEvent, type RefObject } from 'react'

import type {
  ApprovalDecision,
  ApprovalRequestInfo,
  ChatLiveSnapshot,
  ChatMessage,
  PendingQuestionInfo,
  QuestionAnswer,
  SessionDetail,
} from '@widget/api/interface/sessions'
import type { PermissionPresetId } from '@common/config/permissions'
import type { AttachmentDraft, ModelSelection } from '@pages/sessions/interface/types'
import { stepNewer, stepOlder, userTextsOf } from '@pages/sessions/lib/draft-history'
import type { ModelReadiness } from '@widget/lib/model-readiness'
import { useChatDraft } from '@pages/sessions/module/chat/useChatDraft'
import { useChatStream } from '@pages/sessions/module/chat/useChatStream'

/** 历史召回的进行态：展示中下标 -1 表示未在浏览。 */
interface RecallState {
  active: boolean
  index: number
  original: string
}

const IDLE_RECALL: RecallState = { active: false, index: -1, original: '' }

/**
 * 会话聊天组装层：草稿域 + 流域接线，对外保持原有接口。
 * 跨域编排（新对话/切换会话/发送键）收敛在这里，状态分属两个 hook。
 */
export function useSessionChat(options: {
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
}): {
  messages: ChatMessage[]
  live: ChatLiveSnapshot | null
  draft: string
  setDraft: (draft: string) => void
  pendingChat: { projectId: string | null; workspaceDir: string | null } | null
  pendingAttachments: AttachmentDraft[]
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
  refreshHistory: () => void
  approvals: readonly ApprovalRequestInfo[]
  decideApproval: (approvalId: string, decision: ApprovalDecision) => Promise<void>
  questions: readonly PendingQuestionInfo[]
  answerQuestion: (questionId: string, answers: readonly QuestionAnswer[]) => Promise<void>
  holdQuestion: (questionId: string) => Promise<void>
  startDraft: (projectId: string | null, workspaceDir: string | null) => void
  resetForSelect: () => void
  send: (textOverride?: string) => Promise<void>
  /** 模版一键起会话：向服务端已创建的指定会话发送首条提示词。 */
  sendToSession: (sessionId: string, text: string) => Promise<void>
  editAndResend: (sourceId: string, beforeEventId: number, textOverride: string) => Promise<boolean>
  stopGeneration: () => Promise<void>
  regenerate: () => Promise<void>
  addFiles: (files: FileList | readonly File[] | null) => void
  removeAttachment: (index: number) => void
  onComposerKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void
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
  } = options
  const draft = useChatDraft({ selectedId })
  const stream = useChatStream({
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
    draft: {
      draft: draft.draft,
      setDraft: draft.setDraft,
      pendingChat: draft.pendingChat,
      setPendingChat: (target) => {
        if (target === null) {
          draft.clearTarget()
        } else {
          draft.beginTarget(target.projectId, target.workspaceDir)
        }
      },
      pendingAttachments: draft.pendingAttachments,
      replaceAttachments: draft.replaceAttachments,
    },
  })
  const recallRef = useRef<RecallState>(IDLE_RECALL)

  /** 新对话草稿：不落库，首次发送时才创建会话，避免误点产生空记录。 */
  const startDraft = (projectId: string | null, workspaceDir: string | null): void => {
    recallRef.current = IDLE_RECALL
    stream.resetConversation()
    draft.beginTarget(projectId, workspaceDir)
    setError(null)
  }

  /** 切换会话时清理聊天区，目标会话的草稿由草稿域的切换 effect 载入。 */
  const resetForSelect = (): void => {
    recallRef.current = IDLE_RECALL
    stream.resetConversation()
    draft.clearTarget()
  }

  /** 外部写入草稿（输入框/建议）：视为用户编辑，结束历史浏览。 */
  const changeDraft = (value: string): void => {
    recallRef.current = IDLE_RECALL
    draft.setDraft(value)
  }

  const recallOlder = (target: EventTarget & HTMLTextAreaElement): void => {
    const state = recallRef.current
    if (target.selectionStart !== target.value.length) {
      return
    }
    if (!state.active && draft.draft.trim() !== '') {
      return
    }
    const texts = userTextsOf(stream.messages)
    if (texts.length === 0) {
      return
    }
    const stepped = stepOlder(texts, { index: state.index })
    if (stepped === null) {
      return
    }
    recallRef.current = {
      active: true,
      index: stepped.cursor.index,
      original: state.active ? state.original : draft.draft,
    }
    draft.setDraft(stepped.text)
  }

  const recallNewer = (): void => {
    const state = recallRef.current
    if (!state.active) {
      return
    }
    const texts = userTextsOf(stream.messages)
    const stepped = stepNewer(texts, { index: state.index }, state.original)
    recallRef.current = stepped.exited
      ? IDLE_RECALL
      : { active: true, index: stepped.cursor.index, original: state.original }
    draft.setDraft(stepped.text)
  }

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.nativeEvent.isComposing) {
      return
    }
    if (event.key === 'ArrowUp' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      recallOlder(event.currentTarget)
      event.preventDefault()
      return
    }
    if (event.key === 'ArrowDown' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      if (recallRef.current.active) {
        recallNewer()
        event.preventDefault()
      }
      return
    }
    if (event.key === 'Escape' && stream.streaming) {
      event.preventDefault()
      void stream.stopGeneration()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void stream.send()
    }
  }

  return {
    messages: stream.messages,
    live: stream.live,
    draft: draft.draft,
    setDraft: changeDraft,
    pendingChat: draft.pendingChat,
    pendingAttachments: draft.pendingAttachments,
    stopped: stream.stopped,
    streaming: stream.streaming,
    canRetry: stream.canRetry,
    retry: stream.retry,
    historyLoading: stream.historyLoading,
    hasMoreHistory: stream.hasMoreHistory,
    loadingOlder: stream.loadingOlder,
    loadOlder: stream.loadOlder,
    atBottom: stream.atBottom,
    scrollRef: stream.scrollRef,
    onScroll: stream.onScroll,
    scrollToBottom: stream.scrollToBottom,
    refreshHistory: stream.refreshHistory,
    approvals: stream.approvals,
    decideApproval: stream.decideApproval,
    questions: stream.questions,
    answerQuestion: stream.answerQuestion,
    holdQuestion: stream.holdQuestion,
    startDraft,
    resetForSelect,
    send: stream.send,
    /** 跳过新会话的历史拉取，直接把模版提示词作为首条用户消息发送。 */
    sendToSession: (sessionId, text) =>
      stream.send(text, undefined, {
        targetSessionId: sessionId,
        preserveDraft: true,
        skipAttachments: true,
      }),
    editAndResend: stream.editAndResend,
    stopGeneration: stream.stopGeneration,
    regenerate: stream.regenerate,
    addFiles: draft.addFiles,
    removeAttachment: draft.removeAttachment,
    onComposerKey,
  }
}
