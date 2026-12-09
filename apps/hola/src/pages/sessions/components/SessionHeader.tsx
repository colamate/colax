/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import {
  Archive,
  Copy,
  Link2,
  Menu,
  MoreHorizontal,
  PanelRight,
  Pencil,
  RotateCcw,
  Settings,
  Trash2,
} from 'lucide-react'

import { Button } from '@/widgets/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/widgets/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { cn } from '@/widgets/lib/cn'

/**
 * 会话页顶栏：标题（双击重命名）、副标题、连接状态与操作入口。
 * 移动端额外展示打开会话列表按钮；无选中会话时只保留标题。
 */
export function SessionHeader(props: {
  mobile: boolean
  title: string
  subtitle: string
  selectable: boolean
  archived: boolean
  booting: boolean
  onOpenSidebar: () => void
  onRename: () => void
  onOpenConfig: () => void
  onOpenInspector: () => void
  onOpenSettings: () => void
  onArchive: () => void
  onCopyId: () => void
  onCopyLink: () => void
  onDelete: () => void
}): ReactElement {
  return (
    <header className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {props.mobile && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="打开会话列表"
            onClick={props.onOpenSidebar}
          >
            <Menu />
          </Button>
        )}
        <div className="min-w-0">
          <button
            type="button"
            className="group flex max-w-full items-center gap-1.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onDoubleClick={props.onRename}
            onClick={() => {
              if (props.selectable) props.onRename()
            }}
            title={props.selectable ? '双击重命名' : undefined}
          >
            <span className="truncate text-[14px] font-semibold leading-5 tracking-[-0.01em]">
              {props.title}
            </span>
            {props.selectable && (
              <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            )}
          </button>
          <div className="truncate text-[11px] text-muted-foreground">{props.subtitle}</div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <span
          className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex"
          title={props.booting ? '正在连接服务' : '已连接到服务'}
        >
          <span
            className={cn(
              'size-1.5 rounded-full',
              props.booting ? 'bg-amber-500' : 'bg-emerald-500',
            )}
          />
        </span>
        {props.selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="会话配置"
                onClick={props.onOpenConfig}
              >
                <Settings />
              </Button>
            </TooltipTrigger>
            <TooltipContent>会话配置</TooltipContent>
          </Tooltip>
        )}
        {props.selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground"
                aria-label="会话属性"
                onClick={props.onOpenInspector}
              >
                <PanelRight />
              </Button>
            </TooltipTrigger>
            <TooltipContent>会话属性</TooltipContent>
          </Tooltip>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="更多操作">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {props.selectable && (
              <DropdownMenuItem onSelect={props.onRename}>
                <Pencil />
                重命名
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={props.onOpenSettings}>
              <Settings />
              设置
            </DropdownMenuItem>
            {props.selectable && (
              <>
                <DropdownMenuItem onSelect={props.onArchive}>
                  {props.archived ? <RotateCcw /> : <Archive />}
                  {props.archived ? '恢复会话' : '归档会话'}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onCopyId}>
                  <Copy />
                  复制会话 ID
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onCopyLink}>
                  <Link2 />
                  复制会话链接
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={props.onDelete}
                >
                  <Trash2 />
                  删除会话
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
