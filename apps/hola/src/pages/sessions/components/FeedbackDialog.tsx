/**
 * @name FeedbackDialog.tsx
 * @description 消息反馈弹窗：可切换好评/差评，选择分类并填写可选说明后提交。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Textarea } from '@widget/ui/textarea'
import { cx } from '@widget/lib/cx'
import { describe } from '@widget/lib/describe-error'
import {
  FEEDBACK_RATING_LABELS,
  feedbackCategories,
  type FeedbackRating,
} from '@pages/sessions/lib/feedback'
import styles from '@pages/sessions/components/FeedbackDialog.module.css'

/**
 * 消息反馈弹窗：可切换好评/差评，选择分类并填写可选说明后提交。
 * Like/Dislike 与裸 `/feedback` 共用此弹窗。
 */
export function FeedbackDialog(props: {
  open: boolean
  initialRating: FeedbackRating
  /** 被反馈的助手消息 id；裸 `/feedback` 未指定消息时为空。 */
  messageId?: number
  onOpenChange: (open: boolean) => void
  onSubmit: (input: {
    messageId?: number
    rating: FeedbackRating
    category?: string
    note?: string
  }) => Promise<void>
}): ReactElement {
  const [rating, setRating] = useState<FeedbackRating>(props.initialRating)
  const [category, setCategory] = useState<string>('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!props.open) return
    setRating(props.initialRating)
    setCategory('')
    setNote('')
    setError(null)
  }, [props.open, props.initialRating])

  const chooseRating = (next: FeedbackRating): void => {
    setRating(next)
    setCategory('')
  }

  const submit = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await props.onSubmit({
        rating,
        ...(props.messageId === undefined ? {} : { messageId: props.messageId }),
        ...(category === '' ? {} : { category }),
        ...(note.trim() === '' ? {} : { note: note.trim() }),
      })
      props.onOpenChange(false)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className={cx('wgt-FeedbackDialog', styles.content)}>
        <DialogHeader>
          <DialogTitle>消息反馈</DialogTitle>
          <DialogDescription>
            反馈只记录到会话日志，不会进入模型上下文，也不会影响对话内容。
          </DialogDescription>
        </DialogHeader>
        <div className={styles.body} data-testid="feedback-dialog">
          <div className={styles.ratings} role="group" aria-label="反馈评分">
            {(['like', 'dislike'] as const).map((value) => (
              <Button
                key={value}
                variant={rating === value ? 'default' : 'outline'}
                size="sm"
                data-testid={`feedback-rating-${value}`}
                aria-pressed={rating === value}
                onClick={() => chooseRating(value)}
              >
                {value === 'like' ? <ThumbsUp /> : <ThumbsDown />}
                {FEEDBACK_RATING_LABELS[value]}
              </Button>
            ))}
          </div>
          <div className={styles.categories} role="group" aria-label="反馈分类">
            {feedbackCategories(rating).map((item) => (
              <button
                key={item}
                type="button"
                className={cx(styles.category, category === item && styles.categoryActive)}
                data-testid="feedback-category"
                aria-pressed={category === item}
                onClick={() => setCategory(category === item ? '' : item)}
              >
                {item}
              </button>
            ))}
          </div>
          <Textarea
            rows={3}
            data-testid="feedback-note"
            aria-label="补充说明"
            placeholder="补充说明（可选）"
            value={note}
            maxLength={1000}
            onChange={(event) => setNote(event.target.value)}
          />
          {error !== null && (
            <div className={styles.error} role="alert">
              {error}
            </div>
          )}
        </div>
        <DialogFooter className={styles.footer}>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => props.onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            size="sm"
            data-testid="feedback-submit"
            disabled={busy}
            onClick={() => void submit()}
          >
            提交反馈
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
