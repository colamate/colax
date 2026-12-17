/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'

import { ArrowUp, Cpu, Folder, Image, Paperclip, Square, X } from 'lucide-react'

import { Button } from '@/widgets/ui/button'
import { canSendMessage, type ModelReadiness } from '@/widgets/lib/model-readiness'
import { cx } from '@/widgets/lib/cx'
import { Textarea } from '@/widgets/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import type { AttachmentDraft, ModelSelection } from '../interface/types'
import type { ModelModality } from '../../../widgets/api/interface/providers'
import { commandPopupOptions } from '../lib/command-popup'
import { filterSlashCommands, resolveSlashInput, slashCommandQuery } from '../lib/slash-commands'
import { useChatCommands } from '../module/data/useChatCommands'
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
  /** 新会话欢迎态使用 Harness 的两行输入高度，会话内收回到单行高度。 */
  hero: boolean
  draft: string
  onDraftChange: (value: string) => void
  onComposerKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  streaming: boolean
  /** 服务端已判定该会话正在运行（可能来自其他标签页或本地流已断开）。 */
  running: boolean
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
  onRunCommand: (line: string) => void
  onSend: () => void
  onStop: () => void
}): ReactElement {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [slashIndex, setSlashIndex] = useState(0)
  const [popupOpen, setPopupOpen] = useState(false)
  const [popupIndex, setPopupIndex] = useState(0)
  const [commandError, setCommandError] = useState<string | null>(null)
  const commands = useChatCommands()
  const slashQuery = slashCommandQuery(props.draft)
  const slashOptions = slashQuery === null ? [] : filterSlashCommands(slashQuery, commands)
  const activeSlashIndex = Math.min(slashIndex, Math.max(0, slashOptions.length - 1))
  const resolution = resolveSlashInput(props.draft, commands)
  const popupCommand =
    resolution.kind === 'command' &&
    resolution.command.kind === 'popupSelect' &&
    resolution.args === '' &&
    (popupOpen || /\s$/.test(props.draft))
      ? resolution.command
      : null
  const popupOptions =
    popupCommand === null
      ? []
      : commandPopupOptions(popupCommand, {
          modelChoices: props.modelChoices,
          modelSelection: props.modelSelection,
        })
  const activePopupIndex = Math.min(popupIndex, Math.max(0, popupOptions.length - 1))

  useEffect(() => {
    setCommandError(null)
    if (!props.draft.startsWith('/') || resolution.kind !== 'command') {
      setPopupOpen(false)
    }
  }, [props.draft, resolution.kind])

  const chooseSlash = (index: number): void => {
    const command = slashOptions[index]
    if (command === undefined) return
    if (command.kind === 'popupSelect') {
      props.onDraftChange(`/${command.name} `)
      setPopupOpen(true)
      setPopupIndex(0)
    } else {
      props.onDraftChange(`/${command.name}${command.id === 'compact' ? '' : ' '}`)
    }
    setSlashIndex(0)
  }

  const choosePopup = (index: number): void => {
    if (popupCommand === null) return
    const option = popupOptions[index]
    if (option === undefined) return
    if (option.action.type === 'choose-model') {
      props.onChooseModel(option.action.selection)
    } else {
      props.onRunCommand(option.action.line)
    }
    props.onDraftChange('')
    setPopupOpen(false)
    setPopupIndex(0)
  }

  const submit = (): void => {
    if (resolution.kind === 'unknown') {
      setCommandError(
        resolution.name === '' ? '无效的命令输入：/' : `未知命令：/${resolution.name}`,
      )
      return
    }
    if (resolution.kind === 'command' && resolution.command.kind === 'popupSelect') {
      if (!props.draft.endsWith(' ')) props.onDraftChange(`/${resolution.command.name} `)
      setPopupOpen(true)
      setPopupIndex(0)
      return
    }
    setCommandError(null)
    props.onSend()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (popupCommand !== null) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (popupOptions.length > 0) {
          event.preventDefault()
          const delta = event.key === 'ArrowDown' ? 1 : -1
          setPopupIndex((current) => (current + delta + popupOptions.length) % popupOptions.length)
          return
        }
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        choosePopup(activePopupIndex)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        props.onDraftChange('')
        setPopupOpen(false)
        return
      }
    }
    if (slashOptions.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const delta = event.key === 'ArrowDown' ? 1 : -1
        setSlashIndex((current) => (current + delta + slashOptions.length) % slashOptions.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        chooseSlash(activeSlashIndex)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        props.onDraftChange('')
        return
      }
    }
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      (resolution.kind === 'unknown' ||
        (resolution.kind === 'command' && resolution.command.kind === 'popupSelect'))
    ) {
      event.preventDefault()
      submit()
      return
    }
    props.onComposerKey(event)
  }

  return (
    <div
      className={cx('wgt-Composer', styles.wrapper)}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        // 流式生成中不接新附件，避免附件与正在进行的轮次错位。
        if (!props.streaming) {
          props.onAddFiles(event.dataTransfer.files)
        }
      }}
    >
      {resolution.kind === 'unknown' && slashOptions.length === 0 && (
        <div className={styles.status} role="alert" data-testid="command-error">
          {commandError ??
            (resolution.name === '' ? '无效的命令输入：/' : `未知命令：/${resolution.name}`)}
        </div>
      )}
      {popupCommand !== null && (
        <div
          className={styles.slashMenu}
          role="listbox"
          aria-label={`/${popupCommand.name} 选项`}
          data-testid="command-popup"
        >
          <div className={styles.slashMenuTitle}>
            /{popupCommand.name} · {popupCommand.description}
          </div>
          {popupOptions.length === 0 ? (
            <div className={styles.slashDescription}>暂无可选项</div>
          ) : (
            popupOptions.map((option, index) => (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={index === activePopupIndex}
                className={cx(
                  styles.slashItem,
                  index === activePopupIndex && styles.slashItemActive,
                )}
                data-testid="command-popup-option"
                onMouseEnter={() => setPopupIndex(index)}
                onClick={() => choosePopup(index)}
              >
                <span className={styles.slashName}>{option.label}</span>
                {option.current && <span className={styles.slashAlias}>当前</span>}
                {option.detail !== undefined && (
                  <span className={styles.slashDescription}>{option.detail}</span>
                )}
              </button>
            ))
          )}
        </div>
      )}
      {slashOptions.length > 0 && (
        <div
          className={styles.slashMenu}
          role="listbox"
          aria-label="斜杠命令"
          data-testid="slash-command-menu"
        >
          <div className={styles.slashMenuTitle}>DSH 原生命令</div>
          {slashOptions.map((command, index) => (
            <button
              key={command.id}
              type="button"
              role="option"
              aria-selected={index === activeSlashIndex}
              className={cx(styles.slashItem, index === activeSlashIndex && styles.slashItemActive)}
              onMouseEnter={() => setSlashIndex(index)}
              onClick={() => chooseSlash(index)}
            >
              <span className={styles.slashName}>/{command.name}</span>
              {command.aliases.length > 0 && (
                <span className={styles.slashAlias}>/{command.aliases.join(' / /')}</span>
              )}
              <span className={styles.slashDescription}>{command.description}</span>
            </button>
          ))}
        </div>
      )}

      <div className={cx(styles.composer, props.hero && styles.composerHero)}>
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
          onChange={(event) => {
            setCommandError(null)
            props.onDraftChange(event.target.value)
          }}
          onKeyDown={handleKeyDown}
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
                size="iconSm"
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
                    size="iconSm"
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
                size="iconSm"
                className={styles.send}
                aria-label="发送"
                disabled={
                  !canSendMessage(props.readiness, props.draft, props.streaming || props.running)
                }
                title={props.readiness.state === 'unconfigured' ? '先配置模型' : undefined}
                onClick={submit}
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
    </div>
  )
}
