/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useRef, type KeyboardEvent, type ReactElement } from 'react'

import { ArrowUp, Check, ChevronDown, Cpu, Paperclip, Square, X } from 'lucide-react'

import { Button } from '@/widgets/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/widgets/ui/dropdown-menu'
import { Spinner } from '@/widgets/ui/spinner'
import { Textarea } from '@/widgets/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { cn } from '@/widgets/lib/cn'
import styles from '../sessions.module.css'
import type { AttachmentDraft } from '../interface/types'

/** 输入区可选的模型供应商组合。 */
export interface ModelChoice {
  id: string
  label: string
  kind: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  model: string
}

/**
 * 一体化输入区：附件 chips、上方输入、下方工具栏（附件 + 模型选择 + 发送/停止）。
 * 空输入时发送键置灰；生成中同一位置变停止键。
 */
export function Composer(props: {
  draft: string
  onDraftChange: (value: string) => void
  onComposerKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  streaming: boolean
  stopped: boolean
  activity: string | null
  hasSelection: boolean
  currentModelLabel: string
  isDefaultModel: boolean
  modelChoices: ModelChoice[]
  isChoiceActive: (kind: string, model: string) => boolean
  pendingAttachments: AttachmentDraft[]
  onRemoveAttachment: (index: number) => void
  onAddFiles: (files: FileList | null) => void
  onChooseModel: (kind: string | null, model: string | null) => void
  onSend: () => void
  onStop: () => void
}): ReactElement {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <div
      className="w-full"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        props.onAddFiles(event.dataTransfer.files)
      }}
    >
      <div className={cn(styles.composer, 'px-3 pb-2 pt-2.5')}>
        {props.pendingAttachments.length > 0 && (
          <div className="mb-2 px-1">
            <div className="flex flex-wrap gap-1.5">
              {props.pendingAttachments.map((item, index) => (
                <span
                  key={`${item.name}-${index}`}
                  className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <Paperclip className="size-3 text-muted-foreground" />
                  <span className="max-w-40 truncate">{item.name}</span>
                  <button
                    type="button"
                    aria-label={`移除附件 ${item.name}`}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={() => props.onRemoveAttachment(index)}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              仅索引，尚未进入上下文；发送后可在会话配置中查看。
            </p>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            props.onAddFiles(event.target.files)
            event.target.value = ''
          }}
        />

        <Textarea
          value={props.draft}
          onChange={(event) => props.onDraftChange(event.target.value)}
          onKeyDown={props.onComposerKey}
          placeholder="给 Hola 发消息…"
          rows={1}
          disabled={props.streaming}
          aria-label="消息输入框"
          className="min-h-[52px] max-h-52 resize-none border-0 bg-transparent px-1 py-2 text-[15px] leading-6 shadow-none placeholder:text-muted-foreground/80 focus-visible:ring-0 focus-visible:ring-offset-0 disabled:cursor-not-allowed"
        />

        <div className="flex items-center gap-1 px-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 rounded-full text-muted-foreground"
                aria-label="添加附件"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>添加附件（仅索引，不上传）</TooltipContent>
          </Tooltip>

          {!props.hasSelection ? (
            <span className="flex h-8 items-center gap-1.5 rounded-full px-2 text-[12px] text-muted-foreground">
              <Cpu className="size-3.5" />
              本地体验模型
            </span>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 rounded-full px-2.5 text-[12px] font-normal text-muted-foreground hover:text-foreground"
                >
                  <Cpu className="size-3.5" />
                  {props.currentModelLabel}
                  <ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                <DropdownMenuItem onSelect={() => props.onChooseModel(null, null)}>
                  <Check
                    className={cn('size-3.5', props.isDefaultModel ? 'opacity-100' : 'opacity-0')}
                  />
                  本地体验模型
                </DropdownMenuItem>
                {props.modelChoices.map((choice) => (
                  <DropdownMenuItem
                    key={choice.id}
                    onSelect={() => props.onChooseModel(choice.kind, choice.model)}
                  >
                    <Check
                      className={cn(
                        'size-3.5',
                        props.isChoiceActive(choice.kind, choice.model)
                          ? 'opacity-100'
                          : 'opacity-0',
                      )}
                    />
                    {choice.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-[10px] text-muted-foreground sm:inline">
              Enter 发送 · Shift+Enter 换行
            </span>
            {props.streaming ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="size-[34px] shrink-0 rounded-full"
                    aria-label="停止生成"
                    onClick={() => void props.onStop()}
                  >
                    <Square className="size-3.5 fill-current" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>停止生成（Esc）</TooltipContent>
              </Tooltip>
            ) : (
              <Button
                size="icon"
                className="size-[34px] shrink-0 rounded-full shadow-none disabled:bg-secondary disabled:text-muted-foreground"
                aria-label="发送"
                disabled={props.draft.trim() === ''}
                onClick={() => void props.onSend()}
              >
                <ArrowUp className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {(props.streaming || props.stopped) && (
        <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
          {props.streaming ? (
            <>
              <Spinner className="size-3" />
              {props.activity ?? '正在回复…'}
            </>
          ) : (
            <>已停止生成</>
          )}
        </div>
      )}
    </div>
  )
}
