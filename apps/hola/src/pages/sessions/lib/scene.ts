/**
 * @name scene.ts
 * @description 四场景定义、持久化与场景模版变量替换的纯函数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 工作台四场景标识；与后端 `HubScene` / `hola_templates.scene` 对齐。 */
export type SceneId = 'dev' | 'work' | 'study' | 'fun'

/** 场景列表声明顺序，用于侧栏分段控件与持久化校验。 */
export const SCENE_IDS: readonly SceneId[] = ['dev', 'work', 'study', 'fun']

/** 首次进入工作台的默认场景。 */
export const DEFAULT_SCENE: SceneId = 'dev'

/** 当前场景的 localStorage 持久化键。 */
export const SCENE_STORAGE_KEY = 'colax.hola.scene.v1'

/** 场景展示元信息：中文文案用于分段控件与可访问名称。 */
export interface SceneMeta {
  readonly id: SceneId
  readonly label: string
  readonly description: string
}

/** 四场景中文展示信息。 */
export const SCENES: readonly SceneMeta[] = [
  { id: 'dev', label: '开发', description: '排障、例程与代码自动化' },
  { id: 'work', label: '工作', description: '资料研究与结构化交付' },
  { id: 'study', label: '学习', description: '路径规划与复习练习' },
  { id: 'fun', label: '娱乐', description: '故事、角色与创意构思' },
]

/** 最小 Storage 接口，便于单元测试注入内存实现。 */
export interface SceneStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * 校验任意值是否为合法场景标识。
 *
 * @param value 待校验值
 * @returns 合法时返回 true
 */
export function isScene(value: unknown): value is SceneId {
  return typeof value === 'string' && (SCENE_IDS as readonly string[]).includes(value)
}

function safeStorage(): SceneStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    // 隐私模式或禁用存储时退化为仅内存状态。
    return null
  }
}

/**
 * 读取持久化场景；缺失、损坏或非法值统一回退到默认场景。
 *
 * @param storage 可选存储实现，默认使用 window.localStorage
 * @returns 当前场景标识
 */
export function readScene(storage: SceneStorage | null = safeStorage()): SceneId {
  if (storage === null) return DEFAULT_SCENE
  try {
    const raw = storage.getItem(SCENE_STORAGE_KEY)
    return isScene(raw) ? raw : DEFAULT_SCENE
  } catch {
    return DEFAULT_SCENE
  }
}

/**
 * 持久化当前场景；写入失败不影响内存中的场景切换。
 *
 * @param scene 场景标识
 * @param storage 可选存储实现，默认使用 window.localStorage
 * @returns 实际写入的场景标识
 */
export function writeScene(scene: SceneId, storage: SceneStorage | null = safeStorage()): SceneId {
  if (storage !== null) {
    try {
      storage.setItem(SCENE_STORAGE_KEY, scene)
    } catch {
      // 存储不可用时忽略，当前会话内的场景状态仍生效。
    }
  }
  return scene
}

/**
 * 用变量值替换模版提示词中的 `{{变量}}` 占位符。
 *
 * 占位符同名多次出现会全部替换；未提供值的占位符保持原样，便于用户发现遗漏。
 *
 * @param prompt 模版原始提示词
 * @param variables 变量名到替换值的映射；值为空字符串时按空替换
 * @returns 替换后的提示词
 */
export function renderTemplatePrompt(
  prompt: string,
  variables: Record<string, string>,
): string {
  return prompt.replace(/\{\{([^{}]+)\}\}/g, (match, rawKey: string) => {
    const key = rawKey.trim()
    if (!Object.hasOwn(variables, key)) return match
    const value = variables[key]
    return typeof value === 'string' ? value : match
  })
}

/**
 * 判断模版变量是否全部填写（去空白后非空）；用于禁用空提交。
 *
 * @param variables 模版声明的变量名列表
 * @param values 当前表单输入值
 * @returns 全部填写返回 true
 */
export function isTemplateReady(
  variables: readonly string[],
  values: Record<string, string>,
): boolean {
  return variables.every((name) => (values[name] ?? '').trim() !== '')
}
