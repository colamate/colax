/**
 * @name question-draft.ts
 * @description 单个提问卡片未提交的草稿：选中项、补充文本与跳过标记。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 单个提问卡片未提交的草稿：选中项、补充文本与跳过标记。 */
export interface QuestionDraftState {
  selected: Record<string, string[]>
  text: Record<string, string>
  skipped: Record<string, boolean>
}

/** 空草稿。 */
export const EMPTY_QUESTION_DRAFT: QuestionDraftState = {
  selected: {},
  text: {},
  skipped: {},
}

const STORAGE_KEY = 'colax.hola.question-drafts.v1'

type DraftStorage = Pick<Storage, 'getItem' | 'setItem'>

function defaultStorage(): DraftStorage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseDraft(raw: unknown): QuestionDraftState {
  if (!isRecord(raw)) return EMPTY_QUESTION_DRAFT
  const selected: Record<string, string[]> = {}
  if (isRecord(raw.selected)) {
    for (const [key, value] of Object.entries(raw.selected)) {
      if (Array.isArray(value)) {
        selected[key] = value.filter((item): item is string => typeof item === 'string')
      }
    }
  }
  const text: Record<string, string> = {}
  if (isRecord(raw.text)) {
    for (const [key, value] of Object.entries(raw.text)) {
      if (typeof value === 'string') text[key] = value
    }
  }
  const skipped: Record<string, boolean> = {}
  if (isRecord(raw.skipped)) {
    for (const [key, value] of Object.entries(raw.skipped)) {
      if (typeof value === 'boolean') skipped[key] = value
    }
  }
  return { selected, text, skipped }
}

function readStore(storage: DraftStorage | undefined): Record<string, QuestionDraftState> {
  if (storage === undefined) return {}
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (raw === null || raw === '') return {}
    const parsed = JSON.parse(raw) as unknown
    if (!isRecord(parsed)) return {}
    const store: Record<string, QuestionDraftState> = {}
    for (const [id, value] of Object.entries(parsed)) {
      store[id] = parseDraft(value)
    }
    return store
  } catch {
    return {}
  }
}

function writeStore(
  storage: DraftStorage | undefined,
  store: Record<string, QuestionDraftState>,
): void {
  if (storage === undefined) return
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // 存储不可用时草稿只保留在当前页面内。
  }
}

/**
 * 读取某提问的未提交草稿；损坏或缺失时返回空草稿。
 *
 * @param questionId 提问 id
 * @param storage 可注入存储，默认 localStorage
 */
export function readQuestionDraft(
  questionId: string,
  storage: DraftStorage | undefined = defaultStorage(),
): QuestionDraftState {
  return readStore(storage)[questionId] ?? EMPTY_QUESTION_DRAFT
}

/**
 * 写入某提问的草稿，供刷新后恢复。
 *
 * @param questionId 提问 id
 * @param state 草稿状态
 * @param storage 可注入存储，默认 localStorage
 */
export function writeQuestionDraft(
  questionId: string,
  state: QuestionDraftState,
  storage: DraftStorage | undefined = defaultStorage(),
): void {
  const store = readStore(storage)
  store[questionId] = state
  writeStore(storage, store)
}

/** 提交或取消后清除该提问草稿。 */
export function clearQuestionDraft(
  questionId: string,
  storage: DraftStorage | undefined = defaultStorage(),
): void {
  const store = readStore(storage)
  delete store[questionId]
  writeStore(storage, store)
}
