/**
 * @name WorkspaceMenu.tsx
 * @description 工作区视图选项菜单：分组方式、归档筛选、刷新与批量删除入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import {
  Archive,
  ArchiveRestore,
  ArchiveX,
  FolderClosed,
  List,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'

import { Button } from '@widget/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@widget/ui/dropdown-menu'
import type { SessionArchiveFilter, SessionView } from '@common/config/preferences'
import type { SessionItem } from '@widget/api/interface/sessions'
import styles from '@pages/sessions/components/WorkspaceMenu.module.css'

/** 工作区视图选项菜单：分组方式、归档筛选、刷新与批量删除入口。 */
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
  onRefresh: () => void
}): ReactElement {
  const selectView = (value: SessionView): void => {
    props.onViewChange(value)
    props.onOpenChange(false)
  }
  const selectArchive = (value: SessionArchiveFilter): void => {
    props.onArchiveFilterChange(value)
    props.onOpenChange(false)
  }

  return (
    <DropdownMenu open={props.open} onOpenChange={props.onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={`wgt-WorkspaceMenu ${styles.trigger}`}
          aria-label="视图选项"
          title="视图选项"
        >
          <SlidersHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className={styles.menu}>
        <DropdownMenuRadioGroup
          value={props.view}
          onValueChange={(value) => selectView(value as SessionView)}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>分组方式</DropdownMenuLabel>
            <DropdownMenuRadioItem value="project" icon={<FolderClosed />}>
              按工作区
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="flat" icon={<List />}>
              单列表
            </DropdownMenuRadioItem>
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={props.archiveFilter}
          onValueChange={(value) => selectArchive(value as SessionArchiveFilter)}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>筛选会话</DropdownMenuLabel>
            <DropdownMenuRadioItem value="active" icon={<ArchiveX />}>
              隐藏已归档
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="all" icon={<Archive />}>
              全部对话（显示已归档）
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="archived" icon={<ArchiveRestore />}>
              仅显示已归档
            </DropdownMenuRadioItem>
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            props.onRefresh()
            props.onOpenChange(false)
          }}
        >
          <RefreshCw />
          刷新会话
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="danger"
          disabled={props.sessions.length === 0}
          onSelect={() => {
            props.onToggleSelectMode()
            props.onOpenChange(false)
          }}
        >
          {props.selectMode ? <ArchiveX /> : <Trash2 />}
          {props.selectMode ? '退出批量管理' : '批量删除会话'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
