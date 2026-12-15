/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { CircleAlert, Copy, Square } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Spinner } from '@/widgets/ui/spinner'
import { timeLabel } from '../../../widgets/lib/format'
import type { ConversationItem } from '../../../widgets/lib/chat-turns'
import styles from './MessageThread.module.css'
import { TurnView } from './TurnView'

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
  conversation: ConversationItem[]
  streaming: boolean
  activity: string | null
  /** 会话级失败原因：用于解释最后一轮为何没有正文。 */
  fallbackError: string | null
  onCopyText: (text: string) => void
  onRegenerate: () => void
}): ReactElement {
  const now = useNow(props.streaming)
  const lastKey = lastTurnKey(props.conversation)
  return (
    <div className={styles.thread}>
      {props.conversation.map((entry, index) => {
        if (entry.kind === 'notice') {
          const failed = entry.message.role === 'error'
          return (
            <div
              key={`notice-${entry.message.id}`}
              className={failed ? styles.outcomeError : styles.notice}
            >
              {failed ? <CircleAlert /> : <Square />}
              {entry.message.text || (failed ? '本轮运行失败' : '已停止生成')}
            </div>
          )
        }
        const turn = entry.turn
        const isLast = turn.key === lastKey
        return (
          <div
            key={turn.key}
            className={styles.turnBlock}
            data-last-turn={isLast ? 'true' : undefined}
            data-turn-index={index}
          >
            {turn.user !== null && (
              <div className={styles.userRow}>
                <div className={styles.userLine}>
                  <div className={styles.userBubble}>{turn.user.text}</div>
                </div>
                <div className={styles.userMeta}>
                  <span>{timeLabel(turn.user.createdAt)}</span>
                  <button
                    type="button"
                    className={styles.metaIcon}
                    aria-label="复制用户消息"
                    onClick={() => props.onCopyText(turn.user?.text ?? '')}
                  >
                    <Copy />
                  </button>
                </div>
              </div>
            )}
            <TurnView
              turn={turn}
              now={now}
              streaming={props.streaming}
              isLast={isLast}
              fallbackError={isLast ? props.fallbackError : null}
              onCopyText={props.onCopyText}
              onRegenerate={props.onRegenerate}
            />
          </div>
        )
      })}
      {props.streaming && (
        <div className={styles.streaming}>
          <Spinner className={styles.streamingSpinner} />
          <span>{props.activity ?? '正在思考…'}</span>
        </div>
      )}
    </div>
  )
}
