/**
 * @name MessageThread.tsx
 * @description 右键菜单：记录点击位置与待复制/引用的文本。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CircleAlert, CirclePause, Copy, Pencil, Square } from 'lucide-react'
import { useEffect, useState, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react'

import { timeLabel } from '@widget/lib/format'
import { useI18n } from '@common/i18n'
import { Button } from '@widget/ui/button'
import { Textarea } from '@widget/ui/textarea'
import { useContributions } from '@widget/plugins/react'
import { isContinuableError, type ConversationItem } from '@widget/lib/chat-turns'
import type { ChatMessage } from '@widget/api/interface/sessions'
import type { ChatPresentation } from '@pages/sessions/lib/chat-presentation'
import { canEditMessage } from '@pages/sessions/lib/message-edit'
import { runningLabel } from '@pages/sessions/lib/running-status'
import styles from '@pages/sessions/components/MessageThread.module.css'
import { AttachmentImages } from '@pages/sessions/components/AttachmentImages'
import { RunningStatus } from '@pages/sessions/components/RunningStatus'
import { TurnView } from '@pages/sessions/components/TurnView'

/** 右键菜单：记录点击位置与待复制/引用的文本。 */
interface MessageMenuState {
  readonly x: number
  readonly y: number
  readonly text: string
}

/** 每秒刷新一次时间，仅用于进行中轮次的已用时长。 */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return undefined
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])
  return now
}

/**
 * 找出最后一个轮次的 key，供“重新生成”和会话级错误回填只作用于最新一轮。
 *
 * @param conversation 投影后的对话
 * @returns 最后一轮 key；没有轮次时为 null
 */
function lastTurnKey(conversation: readonly ConversationItem[]): string | null {
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    const entry = conversation[index]
    if (entry?.kind === 'turn') return entry.turn.key
  }
  return null
}

/**
 * 消息流：用户气泡右对齐；助手按“过程组 + 阶段回复”的真实顺序渲染，
 * 过程默认收起、回复始终可见，工具与思考可逐行展开。
 * 具体渲染下沉到 TurnView，本组件只做装配、通知与流式指示。
 */
export function MessageThread(props: {
  sessionId: string | null
  conversation: ConversationItem[]
  streaming: boolean
  /** 会话级失败原因：用于解释最后一轮为何没有正文。 */
  fallbackError: string | null
  hasMoreHistory: boolean
  loadingOlder: boolean
  onLoadOlder: () => void
  presentation: ChatPresentation
  onOpenFile?: (path: string, line: number | null) => void
  onCopyText: (text: string) => void
  onQuoteText?: (text: string) => void
  onRegenerate: () => void
  onContinue?: () => void
  /** 运行中或切换会话时关闭编辑入口，避免与正在生成的回合争用会话。 */
  canEdit?: boolean
  editingMessage?: {
    readonly messageId: number
    readonly text: string
    readonly submitting: boolean
  } | null
  onEditUser?: (message: ChatMessage) => void
  onEditChange?: (text: string) => void
  onEditCancel?: () => void
  onEditSubmit?: () => void
  onFeedback?: (rating: 'like' | 'dislike', messageId: number) => void
  feedbackFor?: (messageId: number) => 'like' | 'dislike' | null
}): ReactElement {
  const { t } = useI18n()
  const now = useNow(props.streaming)
  const lastKey = lastTurnKey(props.conversation)
  const contextMenuItems = useContributions('context.menu.message')
  const [menu, setMenu] = useState<MessageMenuState | null>(null)

  useEffect(() => {
    if (menu === null) return undefined
    const close = (): void => setMenu(null)
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menu])

  const openContextMenu = (event: ReactMouseEvent<HTMLDivElement>): void => {
    const selection = window.getSelection()?.toString().trim() ?? ''
    let text = selection
    if (text === '') {
      const copyTarget = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-message-copy]',
      )
      text = copyTarget?.dataset.messageCopy?.trim() ?? ''
    }
    if (text === '') return
    event.preventDefault()
    setMenu({
      x: Math.min(event.clientX, Math.max(8, window.innerWidth - 160)),
      y: Math.min(event.clientY, Math.max(8, window.innerHeight - 96)),
      text,
    })
  }

  return (
    <div className={`wgt-MessageThread ${styles.thread}`} onContextMenu={openContextMenu}>
      {props.hasMoreHistory && (
        <button
          type="button"
          className={styles.loadOlder}
          disabled={props.loadingOlder}
          onClick={props.onLoadOlder}
        >
          {props.loadingOlder ? t('chat.loadingOlder') : t('chat.loadOlder')}
        </button>
      )}
      {props.conversation.map((entry, index) => {
        if (entry.kind === 'notice') {
          const failed = entry.message.role === 'error'
          const paused = failed && isContinuableError(entry.message)
          return (
            <div
              key={`notice-${entry.message.id}`}
              className={
                paused ? styles.outcomePaused : failed ? styles.outcomeError : styles.notice
              }
            >
              {paused ? <CirclePause /> : failed ? <CircleAlert /> : <Square />}
              {paused
                ? '本轮已暂停，当前进度已保留。可以发送消息继续处理。'
                : entry.message.text || (failed ? '本轮运行失败' : '已停止生成')}
            </div>
          )
        }
        const turn = entry.turn
        const isLast = turn.key === lastKey
        const user = turn.user
        const isEditing = user !== null && props.editingMessage?.messageId === user.id
        const editSubmitting = props.editingMessage?.submitting === true
        return (
          <div
            key={turn.key}
            className={styles.turnBlock}
            data-last-turn={isLast ? 'true' : undefined}
            data-turn-index={index}
            data-turn-key={turn.key}
          >
            {user !== null &&
              (isEditing ? (
                <div className={styles.editRow} data-testid="message-edit">
                  <div className={styles.editBox}>
                    <Textarea
                      className={styles.editInput}
                      value={props.editingMessage?.text ?? ''}
                      disabled={editSubmitting}
                      autoFocus
                      rows={3}
                      aria-label={t('chat.editUser')}
                      onChange={(event) => props.onEditChange?.(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return
                        if (event.key === 'Escape') {
                          event.preventDefault()
                          if (!editSubmitting) props.onEditCancel?.()
                          return
                        }
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault()
                          if (!editSubmitting) props.onEditSubmit?.()
                        }
                      }}
                    />
                    <div className={styles.editFooter}>
                      <span className={styles.editHint}>{t('chat.editHint')}</span>
                      <div className={styles.editActions}>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={editSubmitting}
                          onClick={props.onEditCancel}
                          data-testid="message-edit-cancel"
                        >
                          {t('common.cancel')}
                        </Button>
                        <Button
                          size="sm"
                          disabled={
                            editSubmitting || (props.editingMessage?.text.trim() ?? '') === ''
                          }
                          onClick={props.onEditSubmit}
                          data-testid="message-edit-submit"
                        >
                          {editSubmitting ? t('chat.sending') : t('chat.resend')}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className={styles.userRow}>
                  <div className={styles.userLine}>
                    <div className={styles.userBubble} data-message-copy={user.text}>
                      {user.text}
                    </div>
                    <AttachmentImages sessionId={props.sessionId} attachments={user.attachments} />
                  </div>
                  <div className={styles.userMeta}>
                    {user.pending === true && (
                      <span className={styles.pendingBadge}>{t('chat.queued')}</span>
                    )}
                    <span>{timeLabel(user.createdAt)}</span>
                    {props.canEdit === true &&
                      props.onEditUser !== undefined &&
                      canEditMessage(user) && (
                        <button
                          type="button"
                          className={styles.metaIcon}
                          aria-label={t('chat.editUser')}
                          onClick={() => props.onEditUser?.(user)}
                        >
                          <Pencil />
                        </button>
                      )}
                    <button
                      type="button"
                      className={styles.metaIcon}
                      aria-label={t('chat.copyUser')}
                      onClick={() => props.onCopyText(user.text)}
                    >
                      <Copy />
                    </button>
                  </div>
                </div>
              ))}
            <TurnView
              turn={turn}
              now={now}
              streaming={props.streaming}
              isLast={isLast}
              fallbackError={isLast ? props.fallbackError : null}
              presentation={props.presentation}
              onOpenFile={props.onOpenFile}
              onCopyText={props.onCopyText}
              onRegenerate={props.onRegenerate}
              onContinue={props.onContinue}
              onFeedback={props.onFeedback}
              feedbackFor={props.feedbackFor}
            />
          </div>
        )
      })}
      {props.streaming && <RunningStatus label={runningLabel(props.conversation, now)} />}
      {menu !== null && (
        <div
          className={styles.contextMenu}
          role="menu"
          data-testid="message-context-menu"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {contextMenuItems.map((item) => {
            if (item.action === 'quote' && props.onQuoteText === undefined) return null
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className={styles.contextMenuItem}
                onClick={() => {
                  if (item.action === 'copy') props.onCopyText(menu.text)
                  else props.onQuoteText?.(menu.text)
                  setMenu(null)
                }}
              >
                <Icon />
                {item.action === 'copy' ? t('common.copy') : t('common.quote')}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
