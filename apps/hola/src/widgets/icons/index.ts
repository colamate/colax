/**
 * @name index.ts
 * @description Hola 字库（iconfont）统一出口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Hola 字库（iconfont）统一出口。
 *
 * 调用方只从这里取图标：优先用 `<Icon name="...">`；
 * 需要直接组合时可按分类深取（如 `widgets/icons/file-icons`）。
 */
export * from './types'
export * from './registry'
export * from './icon'
export * from './file-icons'
export * from './control-icons'
export * from './status-icons'
export * from './sys-icons'
export * from './provider-icons'
export * from './service-icons'
export * from './nav-icons'
export * from './tool-icons'
