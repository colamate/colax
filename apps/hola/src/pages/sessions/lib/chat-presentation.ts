/**
 * @name chat-presentation.ts
 * @description 对话展示策略：由外观偏好的三个字段组合而成。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  CollapseTiming,
  FoldedReplies,
  Preferences,
  TranscriptViewMode,
} from '../../../common/config/preferences'
import type { AssistantTurn, TurnOutcome } from '../../../widgets/lib/chat-turns'

/** 对话展示策略：由外观偏好的三个字段组合而成。 */
export interface ChatPresentation {
  readonly transcriptMode: TranscriptViewMode
  readonly collapseTiming: CollapseTiming
  readonly foldedReplies: FoldedReplies
}

/**
 * 从偏好投影出对话展示策略。
 *
 * @param preferences 已持久化的用户偏好
 * @returns 展示策略
 */
export function chatPresentationOf(preferences: Preferences): ChatPresentation {
  return {
    transcriptMode: preferences.transcriptMode,
    collapseTiming: preferences.collapseTiming,
    foldedReplies: preferences.foldedReplies,
  }
}

/**
 * 默认是否展开一轮的过程区：运行中展开；完成后按展示档位与收起时机决定。
 *
 * @param turn 助手轮次
 * @param presentation 展示策略
 * @param isLast 是否最后一轮；next-input 时机下保留最新一轮
 * @returns 默认展开状态
 */
export function defaultTurnExpanded(
  turn: AssistantTurn,
  presentation: ChatPresentation,
  isLast: boolean,
): boolean {
  if (!turn.completed) return true
  if (presentation.transcriptMode === 'verbose') return true
  if (presentation.transcriptMode === 'detailed') return true
  if (presentation.transcriptMode === 'compact') return false
  return presentation.collapseTiming === 'next-input' && isLast
}

/**
 * 默认是否展开某个过程组。
 * compact 下一律收起；detailed/verbose 及 next-input 保留的新一轮展开；错误/空结果保持可见。
 *
 * @param turn 助手轮次
 * @param outcome 轮次结果
 * @param presentation 展示策略
 * @param isLast 是否最后一轮
 * @returns 默认展开状态
 */
export function defaultGroupExpanded(
  turn: AssistantTurn,
  outcome: TurnOutcome,
  presentation: ChatPresentation,
  isLast: boolean,
): boolean {
  if (!turn.completed) return presentation.transcriptMode !== 'compact'
  if (outcome === 'error' || outcome === 'empty') return true
  if (presentation.transcriptMode === 'compact') return false
  if (presentation.transcriptMode === 'detailed' || presentation.transcriptMode === 'verbose') {
    return true
  }
  return presentation.collapseTiming === 'next-input' && isLast
}

/**
 * compact 模式下已完成且正常的轮次不再展示过程区，直接保留回复正文。
 *
 * @param turn 助手轮次
 * @param outcome 轮次结果
 * @param presentation 展示策略
 * @returns 是否渲染过程区
 */
export function shouldShowProcess(
  turn: AssistantTurn,
  outcome: TurnOutcome,
  presentation: ChatPresentation,
): boolean {
  return !(
    turn.completed &&
    outcome === 'reply' &&
    presentation.transcriptMode === 'compact'
  )
}

/**
 * verbose 模式不允许收起过程；其余档位允许通过轮次头切换。
 *
 * @param presentation 展示策略
 * @returns 是否允许收起
 */
export function canCollapseTurn(presentation: ChatPresentation): boolean {
  return presentation.transcriptMode !== 'verbose'
}

/**
 * 折叠时按 foldedReplies 过滤助手回复：final 只保留最后一条，all 保留全部。
 *
 * @param replies 按顺序排列的助手回复
 * @param folded 当前是否处于折叠态
 * @param presentation 展示策略
 * @returns 应展示的回复
 */
export function visibleReplies<T>(
  replies: readonly T[],
  folded: boolean,
  presentation: ChatPresentation,
): readonly T[] {
  if (!folded || presentation.foldedReplies === 'all' || replies.length <= 1) {
    return replies
  }
  return replies.slice(-1)
}
