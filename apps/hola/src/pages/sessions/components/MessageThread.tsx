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
import { cn } from '@/widgets/lib/cn'
import { prettyJson, timeLabel } from '../../../widgets/lib/format'
import { turnText, type ConversationItem } from '../../../widgets/lib/chat-turns'
import type { ChatMessage } from '../../../widgets/api/interface/sessions'
import styles from '../sessions.module.css'

/**
 * 消息流：用户气泡右对齐，助手内容无气泡直接铺在画布上。
 * 工具调用默认展示状态徽标，参数与结果收进可折叠的 details。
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
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-7 py-4">
      {props.conversation.map((entry) => {
        if (entry.kind === 'user') {
          const item = entry.message
          return (
            <div key={item.id} className={cn(styles.fadeIn, 'group flex flex-col items-end')}>
              <div className="flex w-full justify-end">
                <div
                  className={cn(
                    styles.message,
                    'max-w-[min(100%,680px)] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-secondary px-4 py-2.5 text-foreground',
                  )}
                >
                  {item.text}
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-1 pr-1 text-[10px] text-muted-foreground transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <span>{timeLabel(item.createdAt)}</span>
              </div>
            </div>
          )
        }
        if (entry.kind === 'notice') {
          return (
            <div
              key={entry.message.id}
              className="flex items-center justify-center gap-1.5 py-1 text-[11px] text-muted-foreground"
            >
              <Square className="size-3" />
              {entry.message.text || '已停止生成'}
            </div>
          )
        }
        const turn = entry.turn
        const conclusion = turnText(turn)
        const lastTextId = turn.texts[turn.texts.length - 1]?.id ?? null
        return (
          <div key={turn.key} className={cn(styles.fadeIn, 'group flex flex-col items-start')}>
            <div className="flex w-full justify-start gap-3">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-foreground text-[10px] font-semibold text-background">
                H
              </span>
              <div className="min-w-0 max-w-[min(100%,680px)] flex-1">
                {turn.reasoning.length > 0 && (
                  <details className="mb-2">
                    <summary className="cursor-pointer select-none text-[12px] text-muted-foreground hover:text-foreground">
                      思考过程
                    </summary>
                    {turn.reasoning.map((reason) => (
                      <Markdown
                        key={reason.id}
                        className="mt-2 border-l border-border pl-3 text-[13px] text-muted-foreground"
                      >
                        {reason.text}
                      </Markdown>
                    ))}
                  </details>
                )}
                {turn.tools.map((toolMessage) => {
                  const tool = toolMessage.tool
                  const status = tool?.status ?? 'running'
                  return (
                    <div
                      key={toolMessage.id}
                      className="mb-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[12px]">
                        <Wrench className="size-3.5 text-muted-foreground" />
                        <span className="font-medium">{tool?.name ?? toolMessage.text}</span>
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
                        <details className="mt-1.5">
                          <summary className="cursor-pointer select-none text-[11px] text-muted-foreground hover:text-foreground">
                            参数与结果
                          </summary>
                          {tool?.arguments !== undefined && tool.arguments !== '' && (
                            <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-background/70 p-2.5 font-mono text-[11px] leading-5">
                              {prettyJson(tool.arguments)}
                            </pre>
                          )}
                          {tool?.output !== undefined && tool.output !== '' && (
                            <pre
                              className={cn(
                                'mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg p-2.5 font-mono text-[11px] leading-5',
                                tool.isError
                                  ? 'bg-destructive/10 text-destructive'
                                  : 'bg-background/70',
                              )}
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
                  <div className={cn(styles.message, 'break-words text-foreground')}>
                    <Markdown>{conclusion}</Markdown>
                  </div>
                )}
                {turn.stopped !== null && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Square className="size-3" />
                    {turn.stopped.text || '已停止生成'}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-1.5 flex items-center gap-1 pl-9 text-[10px] text-muted-foreground transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <span>{timeLabel(turn.createdAt)}</span>
              {conclusion !== '' && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 gap-1 px-1 text-[10px] font-normal text-muted-foreground hover:text-foreground"
                  aria-label="复制 AI 消息"
                  onClick={() => props.onCopyText(conclusion)}
                >
                  <Copy className="size-3" />
                  复制
                </Button>
              )}
              {lastTextId !== null &&
                lastTextId === props.lastAssistantTextId &&
                !props.streaming && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-5 gap-1 px-1 text-[10px] font-normal text-muted-foreground hover:text-foreground"
                    aria-label="重新生成"
                    onClick={() => props.onRegenerate()}
                  >
                    <RefreshCw className="size-3" />
                    重新生成
                  </Button>
                )}
            </div>
          </div>
        )
      })}
      {props.streaming && (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-foreground text-[10px] font-semibold text-background">
            H
          </span>
          <div className="flex items-center gap-2 pt-0.5 text-[12px] text-muted-foreground">
            <Spinner className="size-3.5" />
            {props.activity ?? '正在思考…'}
          </div>
        </div>
      )}
    </div>
  )
}
