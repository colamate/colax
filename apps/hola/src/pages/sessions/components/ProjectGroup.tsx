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
import { cx } from '@/widgets/lib/cx'
import { SESSION_PAGE_SIZE, visibleSessions } from '../lib/session-list'
import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type { GroupableSession } from '../../../widgets/lib/session-groups'
import { SessionRow } from './SessionRow'
import styles from './ProjectGroup.module.css'

/**
 * 工作区分组：默认工作区排在首位，其次是用户工作区。
 * 展开/收起使用打开/关闭文件夹两个独立图标；仅当前会话所属工作区显示浅蓝。
 */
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
  const editable =
    props.project !== undefined &&
    props.onRenameProject !== undefined &&
    props.onEditProject !== undefined &&
    props.onDeleteProject !== undefined

  return (
    <div className={styles.group}>
      <div className={styles.head}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={styles.main}
              onClick={props.onToggle}
              aria-expanded={!props.collapsed}
              title={props.path ?? undefined}
            >
              {props.collapsed ? (
                <Folder className={cx(styles.folder, props.active && styles.folderActive)} />
              ) : (
                <FolderOpen className={cx(styles.folder, props.active && styles.folderActive)} />
              )}
              <span className={styles.label}>{props.label}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>{props.path ?? props.label}</TooltipContent>
        </Tooltip>
        <div className={styles.actions}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.actionButton}
                aria-label={`更多操作 ${props.label}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={props.onNewChat}>
                <Plus />
                在该工作区中新建对话
              </DropdownMenuItem>
              {editable && (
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
                  <DropdownMenuItem variant="danger" onSelect={() => props.onDeleteProject?.()}>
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
        <div className={styles.list}>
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
          {props.sessions.length === 0 && <div className={styles.empty}>暂无会话</div>}
          {props.sessions.length > SESSION_PAGE_SIZE && (
            <button type="button" className={styles.more} onClick={props.onToggleShowAll}>
              {props.showAll ? '收起' : '展示更多'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
