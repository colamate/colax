/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Folder, FolderOpen, MoreHorizontal, Pencil, Plus, Settings, Trash2 } from 'lucide-react'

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
import { SESSION_PAGE_SIZE, visibleSessions } from '../lib/session-list'
import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type { GroupableSession } from '../../../widgets/lib/session-groups'
import { SessionRow } from './SessionRow'

/** 工作区分组：默认工作区排在首位，其次是用户工作区；长列表默认只展示前 5 个并支持展开全部。 */
export function ProjectGroup(props: {
  groupKey: string
  label: string
  path: string | null
  sessions: GroupableSession[]
  collapsed: boolean
  showAll: boolean
  selectedId: string | null
  selectMode: boolean
  checked: Set<string>
  project?: ProjectItem
  /** 选中会话属于本工作区：文件夹图标变浅蓝。 */
  active?: boolean
  onToggle(): void
  onToggleShowAll(): void
  onNewChat(): void
  onRenameProject?(): void
  onEditProject?(): void
  onDeleteProject?(): void
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onRenameSession(id: string): void
  onCopySession(id: string): void
  onArchiveSession(id: string): void
  onUnarchiveSession(id: string): void
  onDeleteSession(id: string): void
}): ReactElement {
  const visible = visibleSessions(props.sessions, props.showAll, props.selectedId)
  return (
    <div className="mb-1">
      <div className="flex items-center gap-0.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-[12px] px-2.5 text-left transition-colors hover:bg-accent"
              onClick={props.onToggle}
              aria-expanded={!props.collapsed}
              title={props.path ?? undefined}
            >
              {/* 展开/收起用独立图标；仅当选中会话属于本工作区时显示浅蓝。 */}
              {props.collapsed ? (
                <Folder
                  className={cn(
                    'size-4 shrink-0',
                    props.active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
              ) : (
                <FolderOpen
                  className={cn(
                    'size-4 shrink-0',
                    props.active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
              )}
              <span className="truncate text-[14px]">{props.label}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>{props.path ?? props.label}</TooltipContent>
        </Tooltip>
        <div className="ml-auto flex shrink-0 items-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 rounded-[8px] text-muted-foreground/80"
                aria-label={`更多操作 ${props.label}`}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={props.onNewChat}>
                <Plus />
                在该工作区中新建对话
              </DropdownMenuItem>
              {props.project !== undefined &&
                props.onRenameProject !== undefined &&
                props.onEditProject !== undefined &&
                props.onDeleteProject !== undefined && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => props.onRenameProject?.()}>
                      <Pencil />
                      重命名
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => props.onEditProject?.()}>
                      <Settings />
                      编辑工作区属性
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => props.onDeleteProject?.()}
                    >
                      <Trash2 />
                      删除工作区
                    </DropdownMenuItem>
                  </>
                )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {!props.collapsed && (
        <div className="mt-0.5 flex flex-col gap-[2px] pl-5">
          {visible.map((item) => (
            <SessionRow
              key={item.id}
              item={item}
              selected={item.id === props.selectedId}
              selectMode={props.selectMode}
              checked={props.checked.has(item.id)}
              onSelect={props.onSelect}
              onCheck={props.onCheck}
              onRename={props.onRenameSession}
              onCopyId={props.onCopySession}
              onArchive={props.onArchiveSession}
              onUnarchive={props.onUnarchiveSession}
              onDelete={props.onDeleteSession}
            />
          ))}
          {props.sessions.length === 0 && (
            <div className="px-2.5 py-1.5 text-[13px] text-muted-foreground">暂无会话</div>
          )}
          {props.sessions.length > SESSION_PAGE_SIZE && (
            <button
              type="button"
              className="w-full px-2.5 py-1 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground"
              onClick={props.onToggleShowAll}
            >
              {props.showAll ? '收起' : '展示更多'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
