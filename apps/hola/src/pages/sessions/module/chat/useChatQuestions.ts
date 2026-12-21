/**
 * @name useChatQuestions.ts
 * @description 会话提问域：消费 SSE 提问帧、恢复未决提问、批量提交回答与申请延长等待。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type {
  ChatFrame,
  PendingQuestionInfo,
  QuestionAnswer,
} from '../../../../widgets/api/interface/sessions'

/**
 * 会话提问域：消费 SSE 提问帧、恢复未决提问、批量提交回答与申请延长等待。
 *
 * @param selectedId 当前会话 id
 * @param running 会话是否运行中；运行中轮询待回答列表
 */
export function useChatQuestions(
  selectedId: string | null,
  running: boolean,
): {
  questions: readonly PendingQuestionInfo[]
  handleFrame: (frame: ChatFrame) => void
  answerQuestion: (questionId: string, answers: readonly QuestionAnswer[]) => Promise<void>
  holdQuestion: (questionId: string) => Promise<void>
} {
  const [questions, setQuestions] = useState<PendingQuestionInfo[]>([])

  useEffect(() => {
    setQuestions([])
    if (selectedId === null) return undefined
    let active = true
    const load = (): void => {
      api
        .listPendingQuestions(selectedId)
        .then((result) => {
          if (active) setQuestions(result.questions)
        })
        .catch(() => undefined)
    }
    load()
    if (!running) {
      return () => {
        active = false
      }
    }
    const timer = window.setInterval(load, 2000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [selectedId, running])

  const handleFrame = useCallback((frame: ChatFrame): void => {
    if (frame.type === 'question-requested' || frame.type === 'question-updated') {
      const incoming = frame.question
      setQuestions((current) =>
        current.some((item) => item.id === incoming.id)
          ? current.map((item) => (item.id === incoming.id ? incoming : item))
          : [...current, incoming],
      )
    } else if (frame.type === 'question-expired') {
      setQuestions((current) =>
        current.map((item) => (item.id === frame.questionId ? { ...item, expired: true } : item)),
      )
    } else if (frame.type === 'question-resolved') {
      setQuestions((current) => current.filter((item) => item.id !== frame.questionId))
    }
  }, [])

  const answerQuestion = useCallback(
    async (questionId: string, answers: readonly QuestionAnswer[]): Promise<void> => {
      if (selectedId === null) throw new Error('会话尚未选择')
      await api.answerQuestion(selectedId, questionId, answers)
      setQuestions((current) => current.filter((item) => item.id !== questionId))
    },
    [selectedId],
  )

  const holdQuestion = useCallback(
    async (questionId: string): Promise<void> => {
      if (selectedId === null) throw new Error('会话尚未选择')
      const result = await api.holdQuestion(selectedId, questionId)
      setQuestions((current) =>
        current.map((item) => (item.id === questionId ? result.question : item)),
      )
    },
    [selectedId],
  )

  return { questions, handleFrame, answerQuestion, holdQuestion }
}
