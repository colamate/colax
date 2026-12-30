/**
 * @name shortcuts.ts
 * @description 读取持久化的快捷键覆盖；损坏或非法项忽略。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type ShortcutActionId =
  | 'new-session'
  | 'toggle-sidebar'
  | 'search'
  | 'add-workspace'
  | 'shortcuts-reference'

export interface ShortcutBinding {
  readonly key: string
  readonly mod: boolean
  readonly alt: boolean
  readonly shift: boolean
}

export interface ShortcutActionDef {
  readonly id: ShortcutActionId
  readonly label: string
  readonly alias: string
  readonly defaultBinding: ShortcutBinding
}

export interface FixedShortcutDef {
  readonly id: string
  readonly label: string
  readonly keys: string
}

export const STORAGE_KEY = 'colax.hola.shortcuts.v1'

export const SHORTCUT_ACTIONS: readonly ShortcutActionDef[] = [
  {
    id: 'new-session',
    label: '新建会话',
    alias: 'new chat session',
    defaultBinding: { key: 'n', mod: true, alt: true, shift: false },
  },
  {
    id: 'toggle-sidebar',
    label: '展开/收起侧边栏',
    alias: 'sidebar toggle',
    defaultBinding: { key: 'b', mod: true, alt: true, shift: false },
  },
  {
    id: 'search',
    label: '搜索会话',
    alias: 'search session',
    defaultBinding: { key: 'k', mod: true, alt: true, shift: false },
  },
  {
    id: 'add-workspace',
    label: '添加工作区',
    alias: 'add workspace',
    defaultBinding: { key: 'o', mod: true, alt: true, shift: false },
  },
  {
    id: 'shortcuts-reference',
    label: '快捷键参考',
    alias: 'keyboard shortcuts',
    defaultBinding: { key: '/', mod: true, alt: false, shift: false },
  },
]

export const FIXED_SHORTCUTS: readonly FixedShortcutDef[] = [
  { id: 'send', label: '发送消息', keys: 'Enter' },
  { id: 'newline', label: '输入换行', keys: 'Shift + Enter' },
  { id: 'history', label: '召回历史输入', keys: '↑ / ↓' },
  { id: 'close', label: '关闭弹层 / 停止生成', keys: 'Esc' },
]

type ShortcutOverrides = Partial<Record<ShortcutActionId, ShortcutBinding>>

function isBinding(value: unknown): value is ShortcutBinding {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.key === 'string' &&
    record.key.length > 0 &&
    typeof record.mod === 'boolean' &&
    typeof record.alt === 'boolean' &&
    typeof record.shift === 'boolean'
  )
}

/** 读取持久化的快捷键覆盖；损坏或非法项忽略。 */
export function readShortcutOverrides(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): ShortcutOverrides {
  if (storage === undefined) return {}
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (raw === null || raw === '') return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (typeof parsed !== 'object' || parsed === null) return {}
    const result: ShortcutOverrides = {}
    for (const action of SHORTCUT_ACTIONS) {
      const value = parsed[action.id]
      if (isBinding(value)) result[action.id] = value
    }
    return result
  } catch {
    return {}
  }
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export function writeShortcutOverrides(
  overrides: ShortcutOverrides,
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  if (storage === undefined) return
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // 存储不可用时保留本次会话内生效。
  }
}

/** 合并默认键位与覆盖项，返回每个动作的当前生效键位。 */
export function resolveShortcutBindings(
  overrides: ShortcutOverrides,
): Record<ShortcutActionId, ShortcutBinding> {
  const result = {} as Record<ShortcutActionId, ShortcutBinding>
  for (const action of SHORTCUT_ACTIONS) {
    result[action.id] = overrides[action.id] ?? action.defaultBinding
  }
  return result
}

export function readShortcutBindings(): Record<ShortcutActionId, ShortcutBinding> {
  return resolveShortcutBindings(readShortcutOverrides())
}

/** 格式化为界面展示的按键符号（如 ⌥⌘N / ⌘/）。 */
export function formatShortcut(binding: ShortcutBinding): string {
  const key = binding.key === '/' ? '/' : binding.key.toUpperCase()
  return `${binding.alt ? '⌥' : ''}${binding.shift ? '⇧' : ''}${binding.mod ? '⌘' : ''}${key}`
}

export interface ShortcutKeyboardLike {
  readonly key: string
  readonly code?: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
  readonly isComposing?: boolean
}

// macOS 按住 Option 时 event.key 会变成布局生成字符（如 ⌥K → ˚、⌥N → Dead），
// 需要用物理按键 code 还原真实键名，否则所有含 Alt 的默认快捷键都无法命中。
const CODE_KEYS: Readonly<Record<string, string>> = {
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
}

function keyFromCode(code: string | undefined): string | null {
  if (code === undefined || code === '') return null
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase()
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  return CODE_KEYS[code] ?? null
}

function eventKeyName(event: ShortcutKeyboardLike): string {
  return event.key.length === 1 ? event.key.toLowerCase() : event.key
}

/** 从事件提取可用于匹配/录制的键名，优先取物理按键 code。 */
function resolveShortcutKey(event: ShortcutKeyboardLike): string {
  const fromCode = keyFromCode(event.code)
  if (fromCode !== null) return fromCode
  return eventKeyName(event)
}

/**
 * 把键盘事件匹配到动作；Meta 与 Ctrl 视为同一种 mod 修饰键。
 * 同时兼容 `event.key` 与 `event.code`，确保 macOS Option 组合仍可命中。
 */
export function matchShortcutAction(
  event: ShortcutKeyboardLike,
  bindings: Record<ShortcutActionId, ShortcutBinding>,
): ShortcutActionId | null {
  if (event.isComposing === true) return null
  const codeKey = keyFromCode(event.code)
  const rawKey = eventKeyName(event)
  const candidates = new Set([rawKey.toLowerCase()])
  if (codeKey !== null) candidates.add(codeKey.toLowerCase())
  const modPressed = event.metaKey || event.ctrlKey
  for (const action of SHORTCUT_ACTIONS) {
    const binding = bindings[action.id]
    if (
      candidates.has(binding.key.toLowerCase()) &&
      binding.mod === modPressed &&
      binding.alt === event.altKey &&
      binding.shift === event.shiftKey
    ) {
      return action.id
    }
  }
  return null
}

/**
 * 从键盘事件捕获新键位；要求至少含 mod 或 alt，避免普通字符抢占输入。
 */
export function captureShortcut(event: ShortcutKeyboardLike): ShortcutBinding | null {
  if (event.isComposing === true || event.key === 'Escape') return null
  if (['Alt', 'Meta', 'Control', 'Shift'].includes(event.key)) return null
  const mod = event.metaKey || event.ctrlKey
  if (!mod && !event.altKey) return null
  const key = resolveShortcutKey(event)
  if (key === '' || key === 'Dead' || key === 'Process' || key === 'Unidentified') return null
  return { key, mod, alt: event.altKey, shift: event.shiftKey }
}

/** 查找与给定键位冲突的其他动作。 */
export function findShortcutConflict(
  binding: ShortcutBinding,
  actionId: ShortcutActionId,
  bindings: Record<ShortcutActionId, ShortcutBinding>,
): ShortcutActionId | null {
  for (const action of SHORTCUT_ACTIONS) {
    if (action.id === actionId) continue
    const other = bindings[action.id]
    if (
      other.key.toLowerCase() === binding.key.toLowerCase() &&
      other.mod === binding.mod &&
      other.alt === binding.alt &&
      other.shift === binding.shift
    ) {
      return action.id
    }
  }
  return null
}

/** 解析存储清除某条覆盖（恢复默认）。 */
export function resetShortcutOverride(
  overrides: ShortcutOverrides,
  actionId: ShortcutActionId,
): ShortcutOverrides {
  const next = { ...overrides }
  delete next[actionId]
  return next
}
