/**
 * @name useSessionFeedback.ts
 * @description 会话反馈域：加载历史反馈、提交新反馈并按消息计算最新评分。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { MessageFeedback } from '../../../../widgets/api/interface/sessions'
import type { FeedbackRating } from '../../lib/feedback'

/** 会话反馈域：加载历史反馈、提交新反馈并按消息计算最新评分。 */
export function useSessionFeedback(selectedId: string | null): {
  feedback: readonly MessageFeedback[]
  ratingFor: (messageId: number) => FeedbackRating | null
  submitFeedback: (input: {
    messageId?: number
    rating: FeedbackRating
    category?: string
    note?: string
  }) => Promise<MessageFeedback>
} {
  const [feedback, setFeedback] = useState<MessageFeedback[]>([])

  useEffect(() => {
    setFeedback([])
    if (selectedId === null) return undefined
    let active = true
    api
      .listFeedback(selectedId)
      .then((result) => {
        if (active) setFeedback(result.feedback)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [selectedId])

  const latestByMessage = useMemo(() => {
    const map = new Map<number, FeedbackRating>()
    for (const item of feedback) {
      if (item.messageId !== null) map.set(item.messageId, item.rating)
    }
    return map
  }, [feedback])

  const ratingFor = useCallback(
    (messageId: number): FeedbackRating | null => latestByMessage.get(messageId) ?? null,
    [latestByMessage],
  )

  const submitFeedback = useCallback(
    async (input: {
      messageId?: number
      rating: FeedbackRating
      category?: string
      note?: string
    }): Promise<MessageFeedback> => {
      if (selectedId === null) throw new Error('会话尚未选择')
      const result = await api.submitFeedback(selectedId, input)
      setFeedback((current) => [...current, result.feedback])
      return result.feedback
    },
    [selectedId],
  )

  return { feedback, ratingFor, submitFeedback }
}
