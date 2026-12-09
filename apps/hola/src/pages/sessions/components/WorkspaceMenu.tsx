/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { FolderPlus, MoreHorizontal, Trash2 } from 'lucide-react'

import { Button } from '@/widgets/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/widgets/ui/popover'
import { Separator } from '@/widgets/ui/separator'
import { cn } from '@/widgets/lib/cn'
import type { SessionArchiveFilter, SessionView } from '../../../common/config/preferences'
import type { SessionItem } from '../../../widgets/api/interface/sessions'

const VIEW_OPTIONS = [
  { value: 'project', label: '按工作区' },
  { value: 'flat', label: '按会话平铺' },
] as const

const ARCHIVE_OPTIONS = [
  { value: 'all', label: '全部会话（显示已归档）' },
  { value: 'active', label: '隐藏已归档' },
  { value: 'archived', label: '仅显示已归档' },
] as const

/**
 * 工作区选项菜单：分组方式、归档筛选、新增工作区与批量删除入口。
 */
export function WorkspaceMenu(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  view: SessionView
  onViewChange: (view: SessionView) => void
  archiveFilter: SessionArchiveFilter
  onArchiveFilterChange: (filter: SessionArchiveFilter) => void
  sessions: SessionItem[]
  selectMode: boolean
  onToggleSelectMode: () => void
  onCreateProject: () => void
}): ReactElement {
  return (
    <Popover open={props.open} onOpenChange={props.onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 rounded-[8px] text-muted-foreground/80"
          aria-label="工作区选项"
        >
          <MoreHorizontal />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 space-y-3">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">分组方式</div>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cn(
                  'rounded-md px-2 py-1.5 text-xs transition-colors',
                  props.view === option.value
                    ? 'bg-background font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={props.view === option.value}
                onClick={() => props.onViewChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">筛选会话</div>
          <div className="grid grid-cols-1 gap-1 rounded-lg bg-muted p-1">
            {ARCHIVE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cn(
                  'rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                  props.archiveFilter === option.value
                    ? 'bg-background font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={props.archiveFilter === option.value}
                onClick={() => props.onArchiveFilterChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <Separator />
        <div className="space-y-2">
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={props.onCreateProject}
          >
            <FolderPlus />
            新增工作区
          </Button>
          <Button
            variant="outline"
            className="w-full justify-start text-destructive hover:text-destructive"
            onClick={props.onToggleSelectMode}
            disabled={props.sessions.length === 0}
          >
            <Trash2 />
            {props.selectMode ? '退出批量管理' : '批量删除会话'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
