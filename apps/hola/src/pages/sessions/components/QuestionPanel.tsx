/**
 * @name QuestionPanel.tsx
 * @description 代理提问卡片：选项、补充文本、跳过与批量提交；显示倒计时，聚焦暂停、可申请延时。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CircleHelp, Clock, Send } from 'lucide-react'
import { useEffect, useRef, useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Textarea } from '@widget/ui/textarea'
import type {
  PendingQuestionInfo,
  QuestionAnswer,
  QuestionItem,
} from '@widget/api/interface/sessions'
import { describe } from '@widget/lib/describe-error'
import { cx } from '@widget/lib/cx'
import { approvalRemainingSeconds } from '@pages/sessions/lib/approval'
import {
  clearQuestionDraft,
  readQuestionDraft,
  writeQuestionDraft,
} from '@pages/sessions/lib/question-draft'
import styles from '@pages/sessions/components/QuestionPanel.module.css'

/**
 * 代理提问卡片：选项、补充文本、跳过与批量提交；显示倒计时，聚焦暂停、可申请延时。
 * 超时后卡片保留并提示 Host 已继续，仍可补答。
 */
export function QuestionPanel(props: {
  question: PendingQuestionInfo
  onAnswer: (questionId: string, answers: readonly QuestionAnswer[]) => Promise<void>
  onHold: (questionId: string) => Promise<void>
}): ReactElement {
  const { question } = props
  const initialRef = useRef(readQuestionDraft(question.id))
  const [selected, setSelected] = useState<Record<string, string[]>>(initialRef.current.selected)
  const [text, setText] = useState<Record<string, string>>(initialRef.current.text)
  const [skipped, setSkipped] = useState<Record<string, boolean>>(initialRef.current.skipped)
  const [focused, setFocused] = useState(false)
  const [held, setHeld] = useState(false)
  const [holdBusy, setHoldBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    writeQuestionDraft(question.id, { selected, text, skipped })
  }, [question.id, selected, text, skipped])

  useEffect(() => {
    setNow(Date.now())
  }, [question.timeoutAt, question.expired])

  useEffect(() => {
    if (question.expired || held || focused) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [question.expired, held, focused])

  const remaining = approvalRemainingSeconds(question.timeoutAt, now)

  const toggleOption = (item: QuestionItem, value: string): void => {
    setSelected((current) => {
      const active = current[item.id] ?? []
      const next = item.multiSelect
        ? active.includes(value)
          ? active.filter((entry) => entry !== value)
          : [...active, value]
        : [value]
      return { ...current, [item.id]: next }
    })
    setSkipped((current) => ({ ...current, [item.id]: false }))
    setError(null)
  }

  const toggleSkip = (itemId: string): void => {
    setSkipped((current) => ({ ...current, [itemId]: !(current[itemId] ?? false) }))
    setError(null)
  }

  const submit = async (): Promise<void> => {
    const answers: QuestionAnswer[] = []
    for (const item of question.items) {
      if (skipped[item.id] === true) {
        answers.push({ questionId: item.id, selected: [], skipped: true })
        continue
      }
      const selectedValues = selected[item.id] ?? []
      const textValue = (text[item.id] ?? '').trim()
      if (selectedValues.length === 0 && textValue === '') {
        setError(`请回答：${item.question}`)
        return
      }
      answers.push({
        questionId: item.id,
        selected: selectedValues,
        ...(textValue === '' ? {} : { text: textValue }),
      })
    }
    setBusy(true)
    setError(null)
    try {
      await props.onAnswer(question.id, answers)
      clearQuestionDraft(question.id)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const hold = async (): Promise<void> => {
    setHoldBusy(true)
    setError(null)
    try {
      await props.onHold(question.id)
      setHeld(true)
      setNow(Date.now())
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setHoldBusy(false)
    }
  }

  const first = question.items[0]

  return (
    <section
      className={`wgt-QuestionPanel ${styles.panel}`}
      data-testid="question-panel"
      aria-label="代理提问"
      onFocusCapture={() => {
        setFocused(true)
        setNow(Date.now())
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false)
          setNow(Date.now())
        }
      }}
    >
      <div className={styles.header}>
        <span className={styles.icon} aria-hidden="true">
          <CircleHelp />
        </span>
        <div className={styles.heading}>
          <div className={styles.title}>{first?.header ?? '代理需要你的确认'}</div>
          <div className={styles.subtitle}>选择一个或多个选项，或填写补充说明后一起提交</div>
        </div>
        <Badge variant="outline">{question.expired ? '已超时' : '等待回答'}</Badge>
      </div>

      {question.items.map((item) => {
        const active = selected[item.id] ?? []
        const itemSkipped = skipped[item.id] === true
        return (
          <div key={item.id} className={styles.item} data-testid="question-item">
            <div className={styles.question}>{item.question}</div>
            {item.options.length > 0 && (
              <div className={styles.options} role="group" aria-label={item.question}>
                {item.options.map((option) => {
                  const isActive = active.includes(option.value)
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={cx(styles.option, isActive && styles.optionActive)}
                      aria-pressed={isActive}
                      data-testid="question-option"
                      data-question-id={item.id}
                      data-option-value={option.value}
                      onClick={() => toggleOption(item, option.value)}
                    >
                      <span className={styles.optionLabel}>{option.label}</span>
                      {option.description !== undefined && (
                        <span className={styles.optionDesc}>{option.description}</span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
            <Textarea
              rows={2}
              className={styles.textarea}
              aria-label={`补充说明：${item.question}`}
              data-testid="question-text"
              data-question-id={item.id}
              value={text[item.id] ?? ''}
              placeholder={item.options.length > 0 ? '其他补充说明（可选）' : '输入你的回答'}
              onChange={(event) => {
                const value = event.target.value
                setText((current) => ({ ...current, [item.id]: value }))
                setError(null)
              }}
            />
            <div className={styles.itemActions}>
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={itemSkipped}
                data-testid="question-skip"
                data-question-id={item.id}
                onClick={() => toggleSkip(item.id)}
              >
                {itemSkipped ? '已跳过此题' : '跳过此题'}
              </Button>
            </div>
          </div>
        )
      })}

      {error !== null && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      <div className={styles.footer}>
        <span className={styles.countdown} data-testid="question-countdown">
          <Clock />
          {question.expired
            ? 'Host 已继续，仍可补充回答'
            : held
              ? '已延长等待时间'
              : focused
                ? `已暂停 · 剩余 ${remaining}s`
                : `剩余 ${remaining}s`}
        </span>
        <Button
          variant="outline"
          size="sm"
          data-testid="question-hold"
          disabled={holdBusy || held || question.expired}
          onClick={() => void hold()}
        >
          再给我一点时间
        </Button>
        <Button
          size="sm"
          data-testid="question-submit"
          disabled={busy}
          onClick={() => void submit()}
        >
          <Send />
          提交回答
        </Button>
      </div>
    </section>
  )
}
