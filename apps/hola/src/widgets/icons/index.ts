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
export * from '@widget/icons/types'
export * from '@widget/icons/registry'
export * from '@widget/icons/icon'
export * from '@widget/icons/file-icons'
export * from '@widget/icons/control-icons'
export * from '@widget/icons/status-icons'
export * from '@widget/icons/sys-icons'
export * from '@widget/icons/provider-icons'
export * from '@widget/icons/service-icons'
export * from '@widget/icons/nav-icons'
export * from '@widget/icons/tool-icons'
