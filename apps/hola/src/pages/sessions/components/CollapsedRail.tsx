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
    <div className="flex h-full w-full flex-col items-center gap-1 p-2">
      <span className="mb-1 grid size-8 place-items-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 text-sm font-bold text-white">
        H
      </span>
      {props.showCollapse && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="展开侧边栏"
              onClick={props.onToggleCollapse}
            >
              <PanelLeftOpen />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">展开侧边栏</TooltipContent>
        </Tooltip>
      )}
      <Separator className="my-1" />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button size="icon" className="size-9" aria-label="新对话" onClick={props.onNewChat}>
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
            className="size-9"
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
            className="size-9"
            aria-label="AI 产品"
            onClick={props.onOpenAiProducts}
          >
            <Bot />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">AI 产品（敬请期待）</TooltipContent>
      </Tooltip>
      <div className="mt-auto flex flex-col items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="rounded-full transition-opacity hover:opacity-80"
              aria-label="账户与设置"
              onClick={props.onOpenAccount}
            >
              <Avatar className="size-8">
                <AvatarFallback>
                  <User className="size-4" />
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
              className="size-8"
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
