/**
 * @name types.ts
 * @description 图标分类：与 `widgets/icons` 下的分类模块一一对应。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { IconName } from '@widget/icons/registry'

/**
 * 图标分类：与 `widgets/icons` 下的分类模块一一对应。
 *
 * - `file` 文件类（文档 / 目录 / 附件 / 空状态）
 * - `control` 操作类（增删改查 / 选择 / 显隐 / 反馈）
 * - `status` 状态类（加载 / 成功 / 失败 / 提示）
 * - `sys` 系统标识（Hola 品牌 / 扩展 / 账号体系）
 * - `provider` 供应商标识（模型厂商抽象标识）
 * - `service` 服务商标识（能力服务：对话 / 图像 / 音频等）
 * - `nav` 导航类（布局开合 / 侧栏入口，补充项）
 * - `tool` 工具类（AI 工具类别映射，补充项）
 */
export type IconCategory =
  'file' | 'control' | 'status' | 'sys' | 'provider' | 'service' | 'nav' | 'tool'

/**
 * 图标尺寸。
 *
 * - `xs` / `md` 取设计令牌 `--icon-xs` / `--icon-md`，与文本和头像对齐。
 * - `inherit` 跟随所在文字字号（`1em`），按钮与菜单项内嵌图标首选。
 */
export type IconSize = 'xs' | 'md' | 'inherit'

/**
 * 统一图标组件属性。
 *
 * @param name 注册表中的图标名（`kebab-case`；供应商 / 服务 / 导航 / 工具类带前缀）
 * @param size 尺寸档位，默认 `md`
 * @param spin 是否旋转（加载态），会自动标记 `data-motion-essential`
 * @param className 额外透传类名（只做布局微调，不写死色值与尺寸）
 * @param label 无障碍名称；缺省时图标为纯装饰（`aria-hidden`）
 */
export interface IconProps {
  name: IconName
  size?: IconSize
  spin?: boolean
  className?: string
  label?: string
}
