/**
 * @name SidebarShell.tsx
 * @description 侧栏外壳属性：只管品牌、新建、折叠与底部账户，中间内容由调用方注入。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { MessageSquarePlus, PanelLeftClose } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

import { Button } from '@widget/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import { Brand } from '@widget/module/brand/brand'
import { sidebarShortcutHint } from '@pages/sessions/lib/sidebar-shortcuts'
import { SidebarAccountMenu } from '@pages/sessions/components/SidebarAccountMenu'
import styles from '@pages/sessions/components/LeftSider.module.css'

/** 侧栏外壳属性：只管品牌、新建、折叠与底部账户，中间内容由调用方注入。 */
export interface SidebarShellProps {
  email: string
  showCollapse: boolean
  onToggleCollapse: () => void
  onNewChat: () => void
  onOpenSettings: () => void
  onOpenShortcuts: () => void
  onSignOut: () => void
  children: ReactNode
}

/**
 * 侧栏外壳：品牌行 / 新建会话 / 中间内容 / 账户菜单。
 * 几何与交互对齐上游 ui-sidebar：品牌可点新建，新会话按钮悬停显示快捷键。
 */
export function SidebarShell(props: SidebarShellProps): ReactElement {
  return (
    <div className={`wgt-SidebarShell wgt-LeftSider ${styles.sider}`}>
      {/* 品牌行 */}
      <div className={styles.brand}>
        <button
          type="button"
          className={styles.brandButton}
          aria-label="新建会话"
          onClick={props.onNewChat}
        >
          <span className={styles.mark} aria-hidden="true">
            H
          </span>
          <Brand className={styles.brandName} />
        </button>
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
            <TooltipContent>
              收起侧边栏
              <span className={styles.tooltipHint}>{sidebarShortcutHint('toggle-sidebar')}</span>
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* 新建会话 */}
      <div className={styles.newChatRow}>
        <button
          type="button"
          className={styles.newChat}
          aria-label="新建会话"
          onClick={props.onNewChat}
        >
          <MessageSquarePlus />
          <span className={styles.newChatLabel}>新会话</span>
          <span className={styles.newChatShortcut} aria-hidden="true">
            {sidebarShortcutHint('new-session')}
          </span>
        </button>
      </div>

      {props.children}

      {/* 账户 */}
      <div className={styles.account}>
        <SidebarAccountMenu
          email={props.email}
          onOpenSettings={props.onOpenSettings}
          onOpenShortcuts={props.onOpenShortcuts}
          onSignOut={props.onSignOut}
        />
      </div>
    </div>
  )
}
