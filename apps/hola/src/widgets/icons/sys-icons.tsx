/**
 * @name sys-icons.tsx
 * @description 系统标识类图标：Hola 品牌、扩展体系与账号体系。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement, SVGProps } from 'react'

/**
 * 系统标识类图标：Hola 品牌、扩展体系与账号体系。
 *
 * `HolaLogoIcon` 为本系统自绘品牌标识（圆角方块 + H 形），
 * 与 lucide 同为 24 网格 / 2px 圆角描边；其余取自 lucide。
 */
export {
  AppWindow as AppWindowIcon,
  Blocks as BlocksIcon,
  Bot as BotIcon,
  Boxes as BoxesIcon,
  Plug as PlugIcon,
  Puzzle as PuzzleIcon,
  Settings as SettingsIcon,
  User as UserIcon,
  UserRound as UserRoundIcon,
} from 'lucide-react'

/**
 * Hola 品牌标识。
 *
 * @param props 透传给 `svg` 的属性（`className` 由统一 `<Icon>` 注入尺寸）
 */
export function HolaLogoIcon(props: SVGProps<SVGSVGElement>): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path d="M9 8.5v7M15 8.5v7M9 12.2h6" />
    </svg>
  )
}
