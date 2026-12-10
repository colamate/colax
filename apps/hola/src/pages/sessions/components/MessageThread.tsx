/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Copy, RefreshCw, Square, Wrench } from 'lucide-react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Markdown } from '@/widgets/ui/markdown'
import { Spinner } from '@/widgets/ui/spinner'
import { cx } from '@/widgets/lib/cx'
import { prettyJson, timeLabel } from '../../../widgets/lib/format'
import { turnText, type ConversationItem } from '../../../widgets/lib/chat-turns'
import type { ChatMessage } from '../../../widgets/api/interface/sessions'
import styles from './MessageThread.module.css'

/**
 * 消息流：用户气泡右对齐，助手内容无气泡直接铺在画布上。
 * 工具调用展示状态徽标，参数与结果收进可折叠的 details。
 */
export function MessageThread(props: {
  conversation: ConversationItem[]
  lastAssistantTextId: ChatMessage['id'] | null
  streaming: boolean
  activity: string | null
  onCopyText: (text: string) => void
  onRegenerate: () => void
}): ReactElement {
  return (
    <div className={styles.thread}>
      {props.conversation.map((entry) => {
        if (entry.kind === 'user') {
          const item = entry.message
          return (
            <div key={item.id} className={styles.userRow}>
              <div className={styles.userLine}>
                <div className={styles.userBubble}>{item.text}</div>
              </div>
              <div className={styles.userMeta}>
                <span>{timeLabel(item.createdAt)}</span>
              </div>
            </div>
          )
        }
        if (entry.kind === 'notice') {
          return (
            <div key={entry.message.id} className={styles.notice}>
              <Square />
              {entry.message.text || '已停止生成'}
            </div>
          )
        }
        const turn = entry.turn
        const conclusion = turnText(turn)
        const lastTextId = turn.texts[turn.texts.length - 1]?.id ?? null
        return (
          <div key={turn.key} className={styles.turn}>
            <div className={styles.turnBody}>
              <span className={styles.avatar}>H</span>
              <div className={styles.turnContent}>
                {turn.reasoning.length > 0 && (
                  <details className={styles.reasoning}>
                    <summary className={styles.reasoningSummary}>思考过程</summary>
                    {turn.reasoning.map((reason) => (
                      <Markdown key={reason.id} className={styles.reasoningText}>
                        {reason.text}
                      </Markdown>
                    ))}
                  </details>
                )}
                {turn.tools.map((toolMessage) => {
                  const tool = toolMessage.tool
                  const status = tool?.status ?? 'running'
                  return (
                    <div key={toolMessage.id} className={styles.toolCard}>
                      <div className={styles.toolHead}>
                        <Wrench />
                        <span className={styles.toolName}>{tool?.name ?? toolMessage.text}</span>
                        <Badge
                          variant={
                            status === 'running'
                              ? 'outline'
                              : status === 'done'
                                ? 'success'
                                : 'destructive'
                          }
                        >
                          {status === 'running' ? '运行中' : status === 'done' ? '已完成' : '失败'}
                        </Badge>
                      </div>
                      {(tool?.arguments !== undefined || tool?.output !== undefined) && (
                        <details className={styles.toolDetails}>
                          <summary className={styles.toolSummary}>参数与结果</summary>
                          {tool?.arguments !== undefined && tool.arguments !== '' && (
                            <pre className={styles.toolPre}>{prettyJson(tool.arguments)}</pre>
                          )}
                          {tool?.output !== undefined && tool.output !== '' && (
                            <pre
                              className={cx(styles.toolPre, tool.isError && styles.toolPreError)}
                            >
                              {tool.output}
                            </pre>
                          )}
                        </details>
                      )}
                    </div>
                  )
                })}
                {conclusion !== '' && (
                  <div className={styles.conclusion}>
                    <Markdown>{conclusion}</Markdown>
                  </div>
                )}
                {turn.stopped !== null && (
                  <div className={styles.stopped}>
                    <Square />
                    {turn.stopped.text || '已停止生成'}
                  </div>
                )}
              </div>
            </div>
            <div className={styles.turnMeta}>
              <span>{timeLabel(turn.createdAt)}</span>
              {conclusion !== '' && (
                <Button
                  variant="ghost"
                  size="sm"
                  className={styles.metaButton}
                  aria-label="复制 AI 消息"
                  onClick={() => props.onCopyText(conclusion)}
                >
                  <Copy />
                  复制
                </Button>
              )}
              {lastTextId !== null &&
                lastTextId === props.lastAssistantTextId &&
                !props.streaming && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={styles.metaButton}
                    aria-label="重新生成"
                    onClick={() => props.onRegenerate()}
                  >
                    <RefreshCw />
                    重新生成
                  </Button>
                )}
            </div>
          </div>
        )
      })}
      {props.streaming && (
        <div className={styles.streaming}>
          <span className={styles.avatar}>H</span>
          <div className={styles.streamingText}>
            <Spinner className={styles.streamingSpinner} />
            {props.activity ?? '正在思考…'}
          </div>
        </div>
      )}
    </div>
  )
}
