/**
 * @name session-list.ts
 * @description 会话列表分页长度：分组默认展示前 N 个，超出显示“展示更多”。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 会话列表分页长度：分组默认展示前 N 个，超出显示“展示更多”。 */
export const SESSION_PAGE_SIZE = 5

/**
 * 分组内可见会话：默认展示前 N 个并保证选中会话可见（对齐 Harness 水位线语义）。
 * 选中项超出水位线时自动扩展到该项；`showAll` 展开全部。
 *
 * @param sessions 分组内按展示顺序排列的会话
 * @param showAll 是否已展开全部
 * @param selectedId 当前选中的会话 id
 * @returns 可见会话；空分组返回空数组
 */
export function visibleSessions<T extends { readonly id: string }>(
  sessions: readonly T[],
  showAll: boolean,
  selectedId: string | null,
): T[] {
  if (showAll || sessions.length <= SESSION_PAGE_SIZE) {
    return [...sessions]
  }
  if (selectedId !== null) {
    const selectedIndex = sessions.findIndex((item) => item.id === selectedId)
    if (selectedIndex >= SESSION_PAGE_SIZE) {
      return sessions.slice(0, selectedIndex + 1)
    }
  }
  return sessions.slice(0, SESSION_PAGE_SIZE)
}

/** 分组是否还有未展示的会话（控制“展示更多”按钮）。 */
export function hasMoreSessions<T extends { readonly id: string }>(
  sessions: readonly T[],
  showAll: boolean,
  selectedId: string | null,
): boolean {
  return visibleSessions(sessions, showAll, selectedId).length < sessions.length
}
