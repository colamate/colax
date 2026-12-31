/**
 * @name CollapsedRail.tsx
 * @description 折叠态图标栏：品牌/展开、新建会话、扩展、添加工作区、搜索与账户。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Blocks, CirclePlus, FolderPlus, LayoutTemplate, PanelLeftOpen, Search } from 'lucide-react'

import { Button } from '@widget/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import { sidebarShortcutHint } from '@pages/sessions/lib/sidebar-shortcuts'
import { SidebarAccountMenu } from '@pages/sessions/components/SidebarAccountMenu'
import styles from '@pages/sessions/components/CollapsedRail.module.css'

/** 折叠态图标栏：品牌/展开、新建会话、扩展、添加工作区、搜索与账户。 */
export function CollapsedRail(props: {
  showCollapse: boolean
  email: string
  onToggleCollapse: () => void
  onNewChat: () => void
  onOpenAssets: () => void
  onOpenTemplates: () => void
  onCreateProject: () => void
  onOpenSearch: () => void
  onOpenSettings: () => void
  onOpenShortcuts: () => void
  onSignOut: () => void
}): ReactElement {
  return (
    <div className={`wgt-CollapsedRail wgt-LeftSider ${styles.rail}`}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={styles.toggle}
            aria-label="展开侧边栏"
            onClick={props.onToggleCollapse}
          >
            <span className={styles.railMark} aria-hidden="true">
              H
            </span>
            <PanelLeftOpen className={styles.panelIcon} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">
          展开侧边栏
          <span className={styles.tooltipHint}>{sidebarShortcutHint('toggle-sidebar')}</span>
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={styles.railButton}
            aria-label="新建会话"
            onClick={props.onNewChat}
          >
            <CirclePlus />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">
          新建会话<span className={styles.tooltipHint}>{sidebarShortcutHint('new-session')}</span>
        </TooltipContent>
      </Tooltip>

      <div className={styles.panelList}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.railButton}
              aria-label="扩展管理"
              onClick={props.onOpenAssets}
            >
              <Blocks />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">扩展管理</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.railButton}
              aria-label="从模版开始"
              data-testid="open-template-dialog"
              onClick={props.onOpenTemplates}
            >
              <LayoutTemplate />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">从模版开始</TooltipContent>
        </Tooltip>
      </div>

      <div className={styles.regionList}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.railButton}
              aria-label="添加工作区"
              onClick={props.onCreateProject}
            >
              <FolderPlus />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            添加工作区
            <span className={styles.tooltipHint}>{sidebarShortcutHint('add-workspace')}</span>
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.railButton}
              aria-label="搜索会话"
              onClick={props.onOpenSearch}
            >
              <Search />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            搜索会话<span className={styles.tooltipHint}>{sidebarShortcutHint('search')}</span>
          </TooltipContent>
        </Tooltip>
      </div>

      <div className={styles.footer}>
        <SidebarAccountMenu
          email={props.email}
          collapsed
          onOpenSettings={props.onOpenSettings}
          onOpenShortcuts={props.onOpenShortcuts}
          onSignOut={props.onSignOut}
        />
      </div>
    </div>
  )
}
