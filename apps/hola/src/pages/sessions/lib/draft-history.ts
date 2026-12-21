/**
 * @name draft-history.ts
 * @description 输入框历史召回：空稿时 ArrowUp 浏览已发送的用户消息。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 输入框历史召回：空稿时 ArrowUp 浏览已发送的用户消息。
 * 对齐上游语义：只有草稿为空才开始浏览；浏览中改动（含撤销）即结束，
 * 草稿回到用户输入；越过最新一条回到空草稿并退出浏览。
 */

export interface RecallCursor {
  /** 正在展示 userTexts 中的下标；-1 表示未在浏览 */
  index: number
}

/** 空闲游标：未在浏览。 */
export const IDLE_CURSOR: RecallCursor = { index: -1 }

/**
 * 从消息中提取可召回的用户文本：只要 user 角色、非空、去连续重复，最新在前。
 *
 * @param messages 会话消息（时间升序）
 * @returns 去重后的用户文本，最新在前
 */
export function userTextsOf(messages: readonly { role: string; text: string }[]): string[] {
  const texts: string[] = []
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message === undefined || message.role !== 'user') {
      continue
    }
    const text = message.text.trim()
    // 按最新在前的顺序去连续重复：与上一个压入的相同即跳过。
    if (text === '' || texts[texts.length - 1] === text) {
      continue
    }
    texts.push(text)
  }
  return texts
}

/**
 * ArrowUp：向更早的消息移动。
 *
 * @param texts `userTextsOf` 的结果（最新在前）
 * @param cursor 当前游标
 * @returns 命中时返回文本与新游标；到头时返回 null（保持当前展示）
 */
export function stepOlder(
  texts: readonly string[],
  cursor: RecallCursor,
): { text: string; cursor: RecallCursor } | null {
  const next = cursor.index + 1
  const text = texts[next]
  if (text === undefined) {
    return null
  }
  return { text, cursor: { index: next } }
}

/**
 * ArrowDown：向更新的消息移动；越过最新一条回到进入浏览前的草稿并退出。
 *
 * @param texts `userTextsOf` 的结果（最新在前）
 * @param cursor 当前游标（必须在浏览中）
 * @param original 进入浏览前草稿框里的原文（一般为空）
 * @returns 文本、新游标与是否已退出浏览
 */
export function stepNewer(
  texts: readonly string[],
  cursor: RecallCursor,
  original: string,
): { text: string; cursor: RecallCursor; exited: boolean } {
  if (cursor.index <= 0) {
    return { text: original, cursor: IDLE_CURSOR, exited: true }
  }
  const text = texts[cursor.index - 1] ?? original
  return { text, cursor: { index: cursor.index - 1 }, exited: false }
}
