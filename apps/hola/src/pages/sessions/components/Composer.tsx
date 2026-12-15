/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useRef, type KeyboardEvent, type ReactElement } from 'react'

import { ArrowUp, Cpu, Folder, Image, Paperclip, Square, X } from 'lucide-react'

import { Button } from '@/widgets/ui/button'
import { Spinner } from '@/widgets/ui/spinner'
import { canSendMessage, type ModelReadiness } from '@/widgets/lib/model-readiness'
import { Textarea } from '@/widgets/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import type { AttachmentDraft, ModelSelection } from '../interface/types'
import type { ModelModality } from '../../../widgets/api/interface/providers'
import { ModelMenu } from './ModelMenu'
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
  /** 支持的输入类型；用于选择器提示与附件能力。 */
  modalities: readonly ModelModality[]
}

/**
 * 一体化输入区：附件 chips、上方输入、下方工具栏（附件 + 模型选择 + 发送/停止）。
 */
export function Composer(props: {
  draft: string
  onDraftChange: (value: string) => void
  onComposerKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  streaming: boolean
  /** 服务端已判定该会话正在运行（可能来自其他标签页或本地流已断开）。 */
  running: boolean
  stopped: boolean
  activity: string | null
  hasSelection: boolean
  currentModelLabel: string
  defaultModelLabel: string
  modelChoices: ModelChoice[]
  modelSelection: ModelSelection
  readiness: ModelReadiness
  projectLabel: string
  reasoningLabel: string | null
  onConfigureModel: () => void
  onConfigureProject: () => void
  pendingAttachments: AttachmentDraft[]
  onRemoveAttachment: (index: number) => void
  onAddFiles: (files: FileList | null) => void
  onChooseModel: (next: ModelSelection) => void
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
                disabled={props.streaming || props.running}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip />
              </Button>
            </TooltipTrigger>
            <TooltipContent>添加附件（仅索引，不上传）</TooltipContent>
          </Tooltip>

          <div className={styles.chipsRow} data-testid="composer-chips">
            <button
              type="button"
              className={styles.contextChip}
              data-testid="composer-chip-project"
              aria-label="配置项目与目录"
              onClick={props.onConfigureProject}
            >
              <Folder />
              <span>{props.projectLabel}</span>
            </button>

            {props.readiness.state === 'unconfigured' ? (
              <button
                type="button"
                className={styles.contextChip}
                data-testid="composer-chip-model"
                aria-label="配置模型"
                onClick={props.onConfigureModel}
              >
                <Cpu />
                <span>配置模型</span>
              </button>
            ) : (
              <span className={styles.modelChip} data-testid="composer-chip-model">
                <ModelMenu
                  className={styles.modelTrigger}
                  currentLabel={
                    (props.hasSelection ? props.currentModelLabel : props.defaultModelLabel) +
                    (props.reasoningLabel === null ? '' : ` · ${props.reasoningLabel}`)
                  }
                  hasSelection={props.hasSelection}
                  current={props.modelSelection}
                  choices={props.modelChoices}
                  defaultModelLabel={props.readiness.label}
                  disabled={props.streaming || props.running}
                  onApply={props.onChooseModel}
                />
              </span>
            )}
          </div>

          <div className={styles.right}>
            {props.streaming || props.running ? (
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
                disabled={
                  !canSendMessage(props.readiness, props.draft, props.streaming || props.running)
                }
                title={props.readiness.state === 'unconfigured' ? '先配置模型' : undefined}
                onClick={() => void props.onSend()}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </div>
      </div>

      {props.readiness.state === 'unconfigured' && (
        <div className={styles.status}>
          先配置模型后才能发送
          <button type="button" className={styles.configLink} onClick={props.onConfigureModel}>
            去配置
          </button>
        </div>
      )}

      {(props.streaming || props.running || props.stopped) && (
        <div className={styles.status}>
          {props.streaming || props.running ? (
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
