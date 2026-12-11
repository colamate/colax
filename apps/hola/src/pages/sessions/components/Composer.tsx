/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useRef, type KeyboardEvent, type ReactElement } from 'react'

import { ArrowUp, Check, ChevronDown, Cpu, Image, Paperclip, Square, X } from 'lucide-react'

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
import { cx } from '@/widgets/lib/cx'
import { describeModelChoice } from '../lib/provider-models'
import type { AttachmentDraft } from '../interface/types'
import styles from './Composer.module.css'

/** 输入区可选的模型供应商组合：主行 + 完整表达所需的元数据行。 */
export interface ModelChoice {
  id: string
  label: string
  kind: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  model: string
  /** 单模型上下文覆盖，无则回退供应商级，全无则为 null。 */
  contextWindow: number | null
  maxOutput: number | null
  /** 厂商目录回填的推理档位；未知为 null。 */
  reasoningEfforts: readonly string[] | null
  /** 供应商是否开启推理（档位未知时的兜底表达）。 */
  reasoning: boolean
}

/**
 * 一体化输入区：附件 chips、上方输入、下方工具栏（附件 + 模型选择 + 发送/停止）。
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
  defaultModelLabel: string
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
      className={styles.wrapper}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        // 流式生成中不接新附件，避免附件与正在进行的轮次错位。
        if (!props.streaming) {
          props.onAddFiles(event.dataTransfer.files)
        }
      }}
    >
      <div className={styles.composer}>
        {props.pendingAttachments.length > 0 && (
          <div className={styles.attachments}>
            <div className={styles.chips}>
              {props.pendingAttachments.map((item, index) => (
                <span key={`${item.name}-${index}`} className={styles.chip}>
                  {item.kind === 'image' ? <Image /> : <Paperclip />}
                  <span className={styles.chipName}>{item.name}</span>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    aria-label={`移除附件 ${item.name}`}
                    onClick={() => props.onRemoveAttachment(index)}
                  >
                    <X />
                  </button>
                </span>
              ))}
            </div>
            <p className={styles.chipNote}>仅索引，尚未进入上下文；发送后可在会话配置中查看。</p>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className={styles.fileInput}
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
          className={styles.textarea}
        />

        <div className={styles.toolbar}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.toolIcon}
                aria-label="添加附件"
                disabled={props.streaming}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip />
              </Button>
            </TooltipTrigger>
            <TooltipContent>添加附件（仅索引，不上传）</TooltipContent>
          </Tooltip>

          {!props.hasSelection ? (
            <span className={styles.modelStatic}>
              <Cpu />
              {props.defaultModelLabel}
            </span>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className={styles.modelTrigger}>
                  <Cpu />
                  {props.currentModelLabel}
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className={styles.modelMenu}>
                <DropdownMenuItem onSelect={() => props.onChooseModel(null, null)}>
                  <Check
                    className={cx(styles.checkIcon, !props.isDefaultModel && styles.checkHidden)}
                  />
                  跟随默认 · {props.defaultModelLabel}
                </DropdownMenuItem>
                {props.modelChoices.map((choice) => {
                  const meta = describeModelChoice(choice)
                  return (
                    <DropdownMenuItem
                      key={choice.id}
                      onSelect={() => props.onChooseModel(choice.kind, choice.model)}
                    >
                      <Check
                        className={cx(
                          styles.checkIcon,
                          !props.isChoiceActive(choice.kind, choice.model) && styles.checkHidden,
                        )}
                      />
                      <span className={styles.choiceText}>
                        <span>{choice.label}</span>
                        {meta !== null && <span className={styles.choiceMeta}>{meta}</span>}
                      </span>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <div className={styles.right}>
            <span className={styles.shortcut}>Enter 发送 · Shift+Enter 换行</span>
            {props.streaming ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon"
                    variant="secondary"
                    className={styles.stop}
                    aria-label="停止生成"
                    onClick={() => void props.onStop()}
                  >
                    <Square className={styles.checkIcon} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>停止生成（Esc）</TooltipContent>
              </Tooltip>
            ) : (
              <Button
                size="icon"
                className={styles.send}
                aria-label="发送"
                disabled={props.draft.trim() === ''}
                onClick={() => void props.onSend()}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </div>
      </div>

      {(props.streaming || props.stopped) && (
        <div className={styles.status}>
          {props.streaming ? (
            <>
              <Spinner className={styles.spinner} />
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
