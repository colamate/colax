/**
 * @name Composer.tsx
 * @description 输入区可选的模型供应商组合：主行 + 完整表达所需的元数据行。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'

import { ArrowUp, Cpu, Folder, Image, ListChecks, Paperclip, Shield, Square, X } from 'lucide-react'

import { Button } from '@widget/ui/button'
import { canSendMessage, type ModelReadiness } from '@widget/lib/model-readiness'
import { cx } from '@widget/lib/cx'
import { Textarea } from '@widget/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import type { SkillItem } from '@widget/api/interface/assets'
import type { ModelModality } from '@widget/api/interface/providers'
import type { SessionExportFormat, SessionItem } from '@widget/api/interface/sessions'
import type { CommandContribution } from '@widget/plugins'
import {
  isPermissionPresetId,
  PERMISSION_PRESETS,
  permissionPresetLabel,
  type PermissionPresetId,
} from '@common/config/permissions'
import type { AttachmentDraft, ModelSelection } from '@pages/sessions/interface/types'
import { commandPopupOptions } from '@pages/sessions/lib/command-popup'
import { parseExportCommandArg } from '@pages/sessions/lib/export'
import {
  insertReference,
  mentionQuery,
  sessionReferenceToken,
} from '@pages/sessions/lib/input-references'
import {
  filterSlashCommands,
  resolveSlashInput,
  slashCommandQuery,
} from '@pages/sessions/lib/slash-commands'
import { useChatCommands } from '@pages/sessions/module/data/useChatCommands'
import { useReferenceCandidates } from '@pages/sessions/module/data/useReferenceCandidates'
import { useSkills } from '@pages/sessions/module/data/useSkills'
import { ModelMenu } from '@pages/sessions/components/ModelMenu'
import styles from '@pages/sessions/components/Composer.module.css'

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
  sessionId: string | null
  sessions: readonly SessionItem[]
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
  onAddFiles: (files: FileList | readonly File[] | null) => void
  onChooseModel: (next: ModelSelection) => void
  permission: PermissionPresetId
  onChoosePermission: (preset: PermissionPresetId) => void
  planMode: boolean
  onExitPlanMode: () => void
  onOpenFeedback: () => void
  onOpenExport: (format?: SessionExportFormat) => void
  onRunCommand: (line: string) => void
  onSend: () => void
  onStop: () => void
}): ReactElement {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const pendingCaretRef = useRef<number | null>(null)
  const [slashIndex, setSlashIndex] = useState(0)
  const [popupOpen, setPopupOpen] = useState(false)
  const [popupIndex, setPopupIndex] = useState(0)
  const [permissionOpen, setPermissionOpen] = useState(false)
  const [commandError, setCommandError] = useState<string | null>(null)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [caret, setCaret] = useState(props.draft.length)
  const [mentionIndex, setMentionIndex] = useState(0)
  const [dismissedMention, setDismissedMention] = useState<number | null>(null)
  const commands = useChatCommands()
  const skills = useSkills()
  const slashQuery = slashCommandQuery(props.draft)
  const commandOptions = slashQuery === null ? [] : filterSlashCommands(slashQuery, commands)
  const skillOptions =
    slashQuery === null
      ? []
      : skills.filter((skill) => skill.name.toLowerCase().includes(slashQuery.toLowerCase()))
  type SlashSuggestion =
    | { key: string; type: 'command'; command: CommandContribution }
    | { key: string; type: 'skill'; skill: SkillItem }
  const suggestions: SlashSuggestion[] = [
    ...commandOptions.map((command) => ({
      key: `command:${command.id}`,
      type: 'command' as const,
      command,
    })),
    ...skillOptions.map((skill) => ({
      key: `skill:${skill.id}`,
      type: 'skill' as const,
      skill,
    })),
  ]
  const activeSlashIndex = Math.min(slashIndex, Math.max(0, suggestions.length - 1))
  const resolution = resolveSlashInput(props.draft, commands)
  const matchingSkill =
    resolution.kind === 'unknown' &&
    skills.some((skill) => skill.name.toLowerCase() === resolution.name.toLowerCase())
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
  const mentionRange = mentionQuery(props.draft, caret)
  const mentionActive =
    mentionRange !== null &&
    mentionRange.start !== dismissedMention &&
    slashQuery === null &&
    popupCommand === null
  const referenceState = useReferenceCandidates({
    active: mentionActive,
    sessionId: props.sessionId,
    query: mentionRange?.query ?? '',
    sessions: props.sessions,
  })
  const referenceRows = referenceState.groups.flatMap((group) =>
    group.items.map((item) => ({ group: group.label, item })),
  )
  const activeMentionIndex = Math.min(mentionIndex, Math.max(0, referenceRows.length - 1))

  useEffect(() => {
    setCommandError(null)
    setDismissedMention(null)
    setMentionIndex(0)
    if (!props.draft.startsWith('/') || resolution.kind !== 'command') {
      setPopupOpen(false)
    }
  }, [props.draft, resolution.kind])

  useEffect(() => {
    const pending = pendingCaretRef.current
    if (pending !== null) {
      pendingCaretRef.current = null
      setCaret(pending)
      const element = textareaRef.current
      element?.focus()
      element?.setSelectionRange(pending, pending)
      return
    }
    setCaret((current) => Math.min(current, props.draft.length))
  }, [props.draft])

  const chooseSlash = (index: number): void => {
    const suggestion = suggestions[index]
    if (suggestion === undefined) return
    if (suggestion.type === 'skill') {
      props.onDraftChange(`/${suggestion.skill.name} `)
      setSlashIndex(0)
      return
    }
    const command = suggestion.command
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
    } else if (popupCommand.name === 'permission' && isPermissionPresetId(option.id)) {
      props.onChoosePermission(option.id)
    } else {
      props.onRunCommand(option.action.line)
    }
    props.onDraftChange('')
    setPopupOpen(false)
    setPopupIndex(0)
  }

  const acceptFiles = (files: FileList | readonly File[] | null): void => {
    if (files === null) return
    const list = Array.from(files)
    if (list.length === 0) return
    const activeChoice =
      props.modelChoices.find(
        (choice) =>
          choice.model === props.modelSelection.model &&
          choice.kind === props.modelSelection.providerKind,
      ) ??
      props.modelChoices.find((choice) => choice.label === props.defaultModelLabel) ??
      props.modelChoices[0]
    const supportsImages = activeChoice === undefined || activeChoice.modalities.includes('image')
    const images = list.filter((file) => file.type.startsWith('image/'))
    if (!supportsImages && images.length > 0) {
      setAttachmentError('当前模型不支持图片输入，已跳过图片附件')
      const allowed = list.filter((file) => !file.type.startsWith('image/'))
      if (allowed.length > 0) props.onAddFiles(allowed)
      return
    }
    setAttachmentError(null)
    props.onAddFiles(list)
  }

  const chooseMention = (index: number): void => {
    if (mentionRange === null) return
    const row = referenceRows[index]
    if (row === undefined) return
    const result = insertReference(props.draft, mentionRange, row.item.insertText)
    pendingCaretRef.current = result.caret
    props.onDraftChange(result.value)
    setMentionIndex(0)
  }

  const submit = (): void => {
    if (
      resolution.kind === 'command' &&
      resolution.command.name === 'feedback' &&
      resolution.args === ''
    ) {
      props.onDraftChange('')
      props.onOpenFeedback()
      return
    }
    if (resolution.kind === 'command' && resolution.command.name === 'export') {
      const parsed = parseExportCommandArg(resolution.args)
      if (!parsed.ok) {
        setCommandError(parsed.message)
        return
      }
      setCommandError(null)
      props.onDraftChange('')
      props.onOpenExport(parsed.format)
      return
    }
    if (resolution.kind === 'unknown') {
      if (matchingSkill) {
        setCommandError(null)
        props.onSend()
        return
      }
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
    if (permissionOpen && event.key === 'Escape') {
      event.preventDefault()
      setPermissionOpen(false)
      return
    }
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
    if (mentionActive && mentionRange !== null) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (referenceRows.length > 0) {
          event.preventDefault()
          const delta = event.key === 'ArrowDown' ? 1 : -1
          setMentionIndex(
            (current) => (current + delta + referenceRows.length) % referenceRows.length,
          )
          return
        }
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && referenceRows.length > 0) {
        event.preventDefault()
        chooseMention(activeMentionIndex)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setDismissedMention(mentionRange.start)
        return
      }
    }
    if (suggestions.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const delta = event.key === 'ArrowDown' ? 1 : -1
        setSlashIndex((current) => (current + delta + suggestions.length) % suggestions.length)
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
        (resolution.kind === 'command' && resolution.command.kind === 'popupSelect') ||
        (resolution.kind === 'command' &&
          resolution.command.name === 'feedback' &&
          resolution.args === '') ||
        (resolution.kind === 'command' && resolution.command.name === 'export'))
    ) {
      if (resolution.kind === 'unknown' && matchingSkill) {
        props.onComposerKey(event)
        return
      }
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
        const rawSession = event.dataTransfer.getData('application/x-hola-session')
        // 流式生成中不接新附件/引用，避免与正在进行的轮次错位。
        if (!props.streaming && rawSession !== '') {
          try {
            const parsed = JSON.parse(rawSession) as { id?: unknown }
            if (typeof parsed.id === 'string') {
              const range = mentionRange ?? { start: caret, end: caret }
              const result = insertReference(props.draft, range, sessionReferenceToken(parsed.id))
              pendingCaretRef.current = result.caret
              props.onDraftChange(result.value)
              return
            }
          } catch {
            // 非法拖拽载荷回落到附件处理。
          }
        }
        if (!props.streaming) {
          acceptFiles(event.dataTransfer.files)
        }
      }}
    >
      {((resolution.kind === 'unknown' && !matchingSkill) ||
        (resolution.kind === 'command' &&
          resolution.command.name === 'export' &&
          commandError !== null)) &&
        suggestions.length === 0 && (
          <div className={styles.status} role="alert" data-testid="command-error">
            {commandError ??
              (resolution.kind === 'unknown'
                ? resolution.name === ''
                  ? '无效的命令输入：/'
                  : `未知命令：/${resolution.name}`
                : '')}
          </div>
        )}
      {permissionOpen && (
        <div
          className={styles.slashMenu}
          role="listbox"
          aria-label="会话权限"
          data-testid="permission-menu"
        >
          <div className={styles.slashMenuTitle}>会话权限</div>
          {PERMISSION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="option"
              aria-selected={props.permission === preset.id}
              data-testid="permission-option"
              className={cx(
                styles.slashItem,
                props.permission === preset.id && styles.slashItemActive,
              )}
              onClick={() => {
                setPermissionOpen(false)
                props.onChoosePermission(preset.id)
              }}
            >
              <span className={styles.slashName}>
                {preset.label}
                {preset.risk ? ' · 高风险' : ''}
                {props.permission === preset.id ? ' · 当前' : ''}
              </span>
              <span className={styles.slashDescription}>{preset.description}</span>
            </button>
          ))}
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
      {mentionActive && (
        <div
          className={styles.slashMenu}
          role="listbox"
          aria-label="引用候选"
          data-testid="reference-menu"
        >
          {referenceState.loading && referenceRows.length === 0 ? (
            <div className={styles.slashDescription}>正在加载引用…</div>
          ) : referenceRows.length === 0 ? (
            <div className={styles.slashDescription}>没有匹配的文件或会话</div>
          ) : (
            referenceRows.map((row, index) => (
              <Fragment key={row.item.id}>
                {(index === 0 || referenceRows[index - 1]?.group !== row.group) && (
                  <div className={styles.slashMenuTitle}>{row.group}</div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={index === activeMentionIndex}
                  className={cx(
                    styles.slashItem,
                    index === activeMentionIndex && styles.slashItemActive,
                  )}
                  data-testid="reference-option"
                  data-reference-kind={row.item.kind}
                  onMouseEnter={() => setMentionIndex(index)}
                  onClick={() => chooseMention(index)}
                >
                  <span className={styles.slashName}>{row.item.label}</span>
                  {row.item.detail !== undefined && (
                    <span className={styles.slashDescription}>{row.item.detail}</span>
                  )}
                </button>
              </Fragment>
            ))
          )}
        </div>
      )}
      {suggestions.length > 0 && (
        <div
          className={styles.slashMenu}
          role="listbox"
          aria-label="斜杠命令"
          data-testid="slash-command-menu"
        >
          <div className={styles.slashMenuTitle}>
            {skillOptions.length > 0 ? '命令与技能' : 'DSH 原生命令'}
          </div>
          {suggestions.map((suggestion, index) => {
            const active = index === activeSlashIndex
            if (suggestion.type === 'skill') {
              return (
                <button
                  key={suggestion.key}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-testid="slash-skill-option"
                  className={cx(styles.slashItem, active && styles.slashItemActive)}
                  onMouseEnter={() => setSlashIndex(index)}
                  onClick={() => chooseSlash(index)}
                >
                  <span className={styles.slashName}>/{suggestion.skill.name}</span>
                  <span className={styles.slashAlias}>技能</span>
                  <span className={styles.slashDescription}>
                    {suggestion.skill.source === 'builtin' ? '内置技能' : '自定义技能'}
                  </span>
                </button>
              )
            }
            const command = suggestion.command
            return (
              <button
                key={suggestion.key}
                type="button"
                role="option"
                aria-selected={active}
                className={cx(styles.slashItem, active && styles.slashItemActive)}
                onMouseEnter={() => setSlashIndex(index)}
                onClick={() => chooseSlash(index)}
              >
                <span className={styles.slashName}>/{command.name}</span>
                {command.aliases.length > 0 && (
                  <span className={styles.slashAlias}>/{command.aliases.join(' / /')}</span>
                )}
                <span className={styles.slashDescription}>{command.description}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className={cx(styles.composer, props.hero && styles.composerHero)}>
        {props.pendingAttachments.length > 0 && (
          <div className={styles.attachments}>
            <div className={styles.chips} data-testid="attachment-rail">
              {props.pendingAttachments.map((item, index) => (
                <span key={`${item.localId ?? item.name}-${index}`} className={styles.chip}>
                  {item.kind === 'image' && item.previewUrl !== undefined ? (
                    <img
                      className={styles.chipThumb}
                      src={item.previewUrl}
                      alt=""
                      data-testid="attachment-preview"
                    />
                  ) : item.kind === 'image' ? (
                    <Image />
                  ) : (
                    <Paperclip />
                  )}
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
            <p className={styles.chipNote}>发送时上传到会话上下文；图片将随消息展示。</p>
          </div>
        )}
        {attachmentError !== null && (
          <div className={styles.status} role="alert" data-testid="attachment-error">
            {attachmentError}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className={styles.fileInput}
          onChange={(event) => {
            acceptFiles(event.target.files)
            event.target.value = ''
          }}
        />

        <Textarea
          ref={textareaRef}
          value={props.draft}
          onChange={(event) => {
            setCommandError(null)
            setCaret(event.target.selectionStart ?? event.target.value.length)
            props.onDraftChange(event.target.value)
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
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
            <TooltipContent>添加附件（发送时上传）</TooltipContent>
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

            <button
              type="button"
              className={styles.contextChip}
              data-testid="composer-chip-permission"
              aria-label="会话权限"
              aria-expanded={permissionOpen}
              onClick={() => setPermissionOpen((open) => !open)}
            >
              <Shield />
              <span>{permissionPresetLabel(props.permission)}</span>
            </button>

            {props.planMode && (
              <button
                type="button"
                className={styles.contextChip}
                data-testid="composer-chip-plan"
                aria-label="退出计划模式"
                onClick={props.onExitPlanMode}
              >
                <ListChecks />
                <span>计划模式</span>
                <X />
              </button>
            )}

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
