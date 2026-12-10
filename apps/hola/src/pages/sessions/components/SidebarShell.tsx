/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { PanelLeftClose, Plus, Settings, User } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

import { Avatar, AvatarFallback } from '@/widgets/ui/avatar'
import { Button } from '@/widgets/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { Brand } from '../../../widgets/module/brand/brand'
import styles from './LeftSider.module.css'

/** 侧栏外壳属性：只管品牌、新建、折叠与底部账户，中间内容由调用方注入。 */
export interface SidebarShellProps {
  accountName: string
  email: string
  showCollapse: boolean
  onToggleCollapse: () => void
  onNewChat: () => void
  onOpenAccount: () => void
  onOpenSettings: () => void
  children: ReactNode
}

/**
 * 侧栏外壳：品牌行 / 新对话 / 中间内容 / 账户。
 * 对应上游 ui-sidebar 的纯外壳职责，不拥有任何浏览器状态。
 */
export function SidebarShell(props: SidebarShellProps): ReactElement {
  return (
    <div className={styles.sider}>
      {/* 品牌行 */}
      <div className={styles.brand}>
        <span className={styles.mark}>H</span>
        <Brand className={styles.brandName} />
        {props.showCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.collapse}
                aria-label="收起侧边栏"
                onClick={props.onToggleCollapse}
              >
                <PanelLeftClose />
              </Button>
            </TooltipTrigger>
            <TooltipContent>收起侧边栏</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* 新会话 */}
      <div className={styles.newChatRow}>
        <button type="button" className={styles.newChat} onClick={props.onNewChat}>
          <Plus />
          新对话
        </button>
      </div>

      {props.children}

      {/* 账户 */}
      <div className={styles.account}>
        <button type="button" className={styles.accountButton} onClick={props.onOpenAccount}>
          <Avatar>
            <AvatarFallback>
              <User />
            </AvatarFallback>
          </Avatar>
          <span className={styles.accountText}>
            <span className={styles.accountName}>{props.accountName}</span>
            <span className={styles.accountEmail}>{props.email}</span>
          </span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.settingsButton}
              aria-label="设置"
              onClick={props.onOpenSettings}
            >
              <Settings />
            </Button>
          </TooltipTrigger>
          <TooltipContent>设置</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
