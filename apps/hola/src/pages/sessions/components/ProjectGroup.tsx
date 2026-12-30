/**
 * @name ProjectGroup.tsx
 * @description 工作区分组：默认工作区排在首位，其次是用户工作区。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type ReactElement } from 'react'

import {
  ChevronRight,
  Folder,
  FolderOpen,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Settings,
  Trash2,
} from 'lucide-react'

import { Button } from '@widget/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@widget/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import { cx } from '@widget/lib/cx'
import { SESSION_PAGE_SIZE, visibleSessions } from '@pages/sessions/lib/session-list'
import type { ProjectItem } from '@widget/api/interface/projects'
import type { GroupableSession } from '@widget/lib/session-groups'
import { SessionRow } from '@pages/sessions/components/SessionRow'
import styles from '@pages/sessions/components/ProjectGroup.module.css'

/**
 * 工作区分组：默认工作区排在首位，其次是用户工作区。
 * 悬停时文件夹让位给展开箭头，行尾出现「更多 + 新会话」快捷操作（对齐上游）。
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
  onCopyLinkSession(id: string): void
  onPinSession(id: string): void
  onUnpinSession(id: string): void
  onForkSession(id: string): void
  onExportSession(id: string): void
  onArchiveSession(id: string): void
  onUnarchiveSession(id: string): void
  onDeleteSession(id: string): void
}): ReactElement {
  const [menuOpen, setMenuOpen] = useState(false)
  const visible = visibleSessions(props.sessions, props.showAll, props.selectedId)
  const hidden = props.sessions.length - visible.length
  const editable =
    props.project !== undefined &&
    props.onRenameProject !== undefined &&
    props.onEditProject !== undefined &&
    props.onDeleteProject !== undefined

  return (
    <div className={cx('wgt-ProjectGroup', styles.group)}>
      <div className={cx(styles.head, menuOpen && styles.menuOpen)}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={styles.main}
              onClick={props.onToggle}
              aria-expanded={!props.collapsed}
              title={props.path ?? undefined}
            >
              <span className={styles.folder}>
                {props.collapsed ? (
                  <Folder className={cx(props.active && styles.folderActive)} />
                ) : (
                  <FolderOpen className={cx(props.active && styles.folderActive)} />
                )}
              </span>
              <span className={styles.chevron}>
                <ChevronRight className={cx(styles.arrow, !props.collapsed && styles.arrowOpen)} />
              </span>
              <span className={styles.label}>{props.label}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>{props.path ?? props.label}</TooltipContent>
        </Tooltip>
        <div className={styles.actions}>
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.actionButton}
                aria-label={`工作区“${props.label}”的操作`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={props.onNewChat}>
                <MessageSquarePlus />
                在该工作区中新建会话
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
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.actionButton}
                aria-label={`在“${props.label}”中新建会话`}
                onClick={props.onNewChat}
              >
                <MessageSquarePlus />
              </Button>
            </TooltipTrigger>
            <TooltipContent>新会话</TooltipContent>
          </Tooltip>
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
              onCopyLink={props.onCopyLinkSession}
              onPin={(id) => props.onPinSession(id)}
              onUnpin={(id) => props.onUnpinSession(id)}
              onFork={props.onForkSession}
              onExport={props.onExportSession}
              onArchive={props.onArchiveSession}
              onUnarchive={props.onUnarchiveSession}
              onDelete={props.onDeleteSession}
            />
          ))}
          {props.sessions.length === 0 && <div className={styles.empty}>暂无会话</div>}
          {props.sessions.length > SESSION_PAGE_SIZE && (props.showAll || hidden > 0) && (
            <button type="button" className={styles.more} onClick={props.onToggleShowAll}>
              {props.showAll ? '收起' : `展开其余 ${hidden} 个会话`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
