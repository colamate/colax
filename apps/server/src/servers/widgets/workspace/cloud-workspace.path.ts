/**
 * @name cloud-workspace.path.ts
 * @description 云端个人目录的纯路径规则：统一根路径、校验目录名与阻止路径穿越。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 云端未配置根目录时使用的默认根。 */
export const DEFAULT_CLOUD_WORKSPACE_ROOT = '/workspaces'

/**
 * 规范化云端工作区根路径：补前导斜杠、去掉末尾斜杠与重复斜杠。
 *
 * @param configuredRoot 环境变量 `HOLA_SESSION_WORKSPACE_ROOT`
 * @returns 以 `/` 开头且无尾随斜杠的根路径
 */
export function normalizeCloudWorkspaceRoot(configuredRoot: string): string {
  const raw = configuredRoot.trim() === '' ? DEFAULT_CLOUD_WORKSPACE_ROOT : configuredRoot.trim()
  const cleaned = raw.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/, '')
  if (cleaned === '') return '/'
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`
}

/**
 * 计算某用户的个人目录根路径。
 *
 * @param ownerId 用户 ID（JWT `sub`）
 * @param configuredRoot 环境变量 `HOLA_SESSION_WORKSPACE_ROOT`
 * @returns `<root>/<ownerId>`
 * @throws ownerId 为空或包含路径分隔符时抛出 Error
 */
export function personalRootPath(ownerId: string, configuredRoot = ''): string {
  const id = ownerId.trim()
  if (id === '' || id === '.' || id === '..' || id.includes('/') || id.includes('\\')) {
    throw new Error('Invalid workspace owner id')
  }
  const root = normalizeCloudWorkspaceRoot(configuredRoot)
  return root === '/' ? `/${id}` : `${root}/${id}`
}

/**
 * 以 POSIX 规则拼接两个路径段，避免不同平台的 path.join 差异。
 *
 * @param parent 父目录绝对路径
 * @param segment 单个子目录名（调用方需先校验不含分隔符）
 * @returns 拼接后的绝对路径
 */
export function joinCloudPath(parent: string, segment: string): string {
  if (parent === '/') return `/${segment}`
  return `${parent.replace(/\/+$/, '')}/${segment}`
}

/**
 * 判断目标路径是否位于指定根目录内（含根目录自身）。
 *
 * @param root 个人目录根路径
 * @param target 待校验路径
 */
export function isPathInside(root: string, target: string): boolean {
  return target === root || target.startsWith(`${root}/`)
}

/**
 * 规范化云端绝对路径；拒绝相对路径、反斜杠、空字节、`.` 与 `..` 路径段。
 *
 * @param input 请求传入的目录路径
 * @returns 规范化后的绝对路径；非法时返回 null
 */
export function normalizeCloudPath(input: string): string | null {
  const trimmed = input.trim()
  if (trimmed === '' || !trimmed.startsWith('/') || trimmed.includes('\\')) return null
  if (trimmed.includes('\0')) return null
  const segments = trimmed.split('/')
  const kept: string[] = []
  for (const segment of segments) {
    if (segment === '') continue
    if (segment === '.' || segment === '..') return null
    kept.push(segment)
  }
  return kept.length === 0 ? '/' : `/${kept.join('/')}`
}

/** 判断字符串中是否含 ASCII 控制字符（含空字节与 DEL）。 */
function hasControlChar(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

/**
 * 校验并规范化新建目录名称。
 *
 * @param input 用户输入名称
 * @returns 去掉首尾空白后的合法名称
 * @throws Error 名称为空、过长、含路径分隔符或控制字符时抛出
 */
export function normalizeDirectoryName(input: string): string {
  const name = input.trim()
  if (name === '' || name === '.' || name === '..') {
    throw new Error('INVALID_DIRECTORY_NAME')
  }
  if (name.length > 128) {
    throw new Error('INVALID_DIRECTORY_NAME')
  }
  if (name.includes('/') || name.includes('\\') || hasControlChar(name)) {
    throw new Error('INVALID_DIRECTORY_NAME')
  }
  return name
}
