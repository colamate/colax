/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Blocks, Bot, PanelLeftOpen, Plus, Settings, User } from 'lucide-react'

import { Avatar, AvatarFallback } from '@/widgets/ui/avatar'
import { Button } from '@/widgets/ui/button'
import { Separator } from '@/widgets/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import styles from './CollapsedRail.module.css'

/** 折叠态图标栏：新对话、扩展、AI 产品入口与底部账户。 */
export function CollapsedRail(props: {
  showCollapse: boolean
  accountName: string
  onToggleCollapse: () => void
  onNewChat: () => void
  onOpenAssets: () => void
  onOpenAiProducts: () => void
  onOpenAccount: () => void
  onOpenSettings: () => void
}): ReactElement {
  return (
    <div className={styles.rail}>
      <span className={styles.mark}>H</span>
      {props.showCollapse && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.toggle}
              aria-label="展开侧边栏"
              onClick={props.onToggleCollapse}
            >
              <PanelLeftOpen />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">展开侧边栏</TooltipContent>
        </Tooltip>
      )}
      <Separator />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            className={styles.newChat}
            aria-label="新对话"
            onClick={props.onNewChat}
          >
            <Plus />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">新对话</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={styles.newChat}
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
            className={styles.newChat}
            aria-label="AI 产品"
            onClick={props.onOpenAiProducts}
          >
            <Bot />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">AI 产品（敬请期待）</TooltipContent>
      </Tooltip>
      <div className={styles.footer}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={styles.avatar}
              aria-label="账户与设置"
              onClick={props.onOpenAccount}
            >
              <Avatar>
                <AvatarFallback>
                  <User />
                </AvatarFallback>
              </Avatar>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{props.accountName}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.toggle}
              aria-label="设置"
              onClick={props.onOpenSettings}
            >
              <Settings />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">设置</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
