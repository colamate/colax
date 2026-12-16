/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/**
 * 导航类图标（补充分类）：布局开合与侧栏入口。
 *
 * 与操作类的区别：导航图标只表达“去哪里 / 开合什么面板”，
 * 不表达增删改查。侧栏、顶栏、抽屉入口由此取图，
 * 实现上复用同一套 lucide 形，语义上与操作解耦。
 */
export {
  Blocks as NavAssetsIcon,
  Menu as NavMenuIcon,
  MessageSquare as NavChatIcon,
  PanelLeftClose as NavSidebarCloseIcon,
  PanelLeftOpen as NavSidebarOpenIcon,
  PanelRight as NavPanelIcon,
  Plus as NavNewIcon,
  Route as NavTrajectoryIcon,
  Settings as NavSettingsIcon,
  UserRound as NavAccountIcon,
} from 'lucide-react'
