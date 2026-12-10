/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Copy, Square } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Spinner } from '@/widgets/ui/spinner'
import { timeLabel } from '../../../widgets/lib/format'
import type { ConversationItem } from '../../../widgets/lib/chat-turns'
import type { ChatMessage } from '../../../widgets/api/interface/sessions'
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
 * 消息流：用户气泡右对齐；助手按“过程组 + 阶段回复”的真实顺序渲染，
 * 过程默认收起、回复始终可见，工具与思考可逐行展开。
 * 具体渲染下沉到 TurnView，本组件只做装配、通知与流式指示。
 */
export function MessageThread(props: {
  conversation: ConversationItem[]
  lastAssistantTextId: ChatMessage['id'] | null
  streaming: boolean
  activity: string | null
  onCopyText: (text: string) => void
  onRegenerate: () => void
}): ReactElement {
  const now = useNow(props.streaming)
  return (
    <div className={styles.thread}>
      {props.conversation.map((entry) => {
        if (entry.kind === 'notice') {
          return (
            <div key={`notice-${entry.message.id}`} className={styles.notice}>
              <Square />
              {entry.message.text || '已停止生成'}
            </div>
          )
        }
        const turn = entry.turn
        return (
          <div key={turn.key} className={styles.turnBlock}>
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
              lastAssistantTextId={props.lastAssistantTextId}
              streaming={props.streaming}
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
