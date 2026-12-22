/**
 * @name session-selection.ts
 * @description 列表刷新后决定当前选中会话的依据。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 列表刷新后决定当前选中会话的依据。 */
export interface SessionSelectionInput {
  readonly current: string | null
  readonly sessionIds: readonly string[]
  readonly remembered: string | null
  /** 用户显式点击「新建会话」进入的草稿态；刷新列表时不得自动跳回旧会话。 */
  readonly draftNewChat: boolean
  /** 新建会话刚落库、暂未进入列表时的兜底 id。 */
  readonly createdSessionId: string | null
}

/**
 * 根据列表刷新结果计算当前选中会话。
 * 新建会话草稿态必须保持 null；否则保留现有/上次/首条会话。
 *
 * @param input 当前选择、列表与草稿态
 * @returns 下一次选中的会话 id；无会话时为 null
 */
/**
 * 点击会话行时是否需要重置聊天区：重复点击当前会话不得清空已加载消息。
 *
 * @param currentId 当前选中的会话 id
 * @param nextId 即将选中的会话 id
 * @returns 目标与当前不同时返回 true
 */
export function shouldResetConversationForSelection(
  currentId: string | null,
  nextId: string,
): boolean {
  return currentId !== nextId
}

export function resolveLoadedSelectedId(input: SessionSelectionInput): string | null {
  const { current, sessionIds, remembered, draftNewChat, createdSessionId } = input
  if (
    current !== null &&
    (sessionIds.includes(current) || current === createdSessionId)
  ) {
    return current
  }
  if (draftNewChat && current === null) return null
  if (remembered !== null && sessionIds.includes(remembered)) return remembered
  return sessionIds[0] ?? null
}
