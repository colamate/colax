/**
 * @name SidebarAccountMenu.tsx
 * @description 侧栏底部账户菜单属性：展开态显示邮箱，收起态保留同款入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Keyboard, LogOut, Settings, UserRound } from 'lucide-react'

import { UCENTER_PROFILE_URL } from '@common/config/ucenter'
import { platform } from '@widget/platform'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@widget/ui/dropdown-menu'
import { cx } from '@widget/lib/cx'
import styles from '@pages/sessions/components/SidebarAccountMenu.module.css'

/** 侧栏底部账户菜单属性：展开态显示邮箱，收起态保留同款入口。 */
export interface SidebarAccountMenuProps {
  email: string
  collapsed?: boolean
  onOpenSettings: () => void
  onOpenShortcuts: () => void
  onSignOut: () => void
}

/**
 * 侧栏账户入口：单击邮箱向上打开菜单，提供设置、快捷键与退出登录。
 * 与 Harness 宿主内的 Hola 账户触发器保持同一几何（32px 高、12px 字号）。
 */
export function SidebarAccountMenu(props: SidebarAccountMenuProps): ReactElement {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cx(
            'wgt-SidebarAccountMenu',
            styles.trigger,
            props.collapsed === true && styles.collapsed,
          )}
          aria-label={props.email}
          title={props.email}
        >
          <span className={styles.label}>{props.email}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className={styles.menu}>
        <DropdownMenuItem onSelect={props.onOpenSettings}>
          <Settings />
          设置
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => platform.openUrl(UCENTER_PROFILE_URL)}
          data-testid="account-personal-center"
        >
          <UserRound />
          个人中心
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={props.onOpenShortcuts}>
          <Keyboard />
          快捷键
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={props.onSignOut}>
          <LogOut />
          退出登录
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
