/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  Blocks,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'

import { Avatar, AvatarFallback } from '@/widgets/ui/avatar'
import { Button } from '@/widgets/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { cn } from '@/widgets/lib/cn'
import { Brand } from '../../../widgets/module/brand/brand'
import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type { SessionItem } from '../../../widgets/api/interface/sessions'
import type { SessionArchiveFilter, SessionView } from '../../../common/config/preferences'
import type { SessionGroup } from '../../../widgets/lib/session-groups'
import { SessionRow } from './SessionRow'
import { ProjectGroup } from './ProjectGroup'
import { WorkspaceMenu } from './WorkspaceMenu'
import { CollapsedRail } from './CollapsedRail'

/** 左侧栏属性：四个分区共用同一会话数据源，工作区支持搜索与配置。 */
export interface LeftSiderProps {
  accountName: string
  email: string
  sessions: SessionItem[]
  groups: SessionGroup[]
  projects: ProjectItem[]
  query: string
  onQueryChange(value: string): void
  collapsed: boolean
  showCollapse: boolean
  view: SessionView
  archiveFilter: SessionArchiveFilter
  onArchiveFilterChange(filter: SessionArchiveFilter): void
  selectedId: string | null
  loading: boolean
  selectMode: boolean
  checked: Set<string>
  viewMenuOpen: boolean
  onViewMenuOpen(open: boolean): void
  onViewChange(view: SessionView): void
  onNewChat(): void
  onToggleCollapse(): void
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onToggleSelectMode(): void
  onSelectAll(): void
  onNewChatInProject(projectId: string): void
  onDeleteChecked(): void
  onDeleteSession(id: string): void
  onRenameSession(id: string): void
  onCopySession(id: string): void
  onArchiveSession(id: string): void
  onUnarchiveSession(id: string): void
  onRenameProject(project: ProjectItem): void
  onEditProject(project: ProjectItem): void
  onDeleteProject(project: ProjectItem): void
  collapsedProjects: Set<string>
  onToggleProject(key: string): void
  expandedSessions: Set<string>
  onToggleSessionExpanded(key: string): void
  onCreateProject(): void
  onOpenAssets(): void
  onOpenAiProducts(): void
  onOpenSettings(): void
  onOpenAccount(): void
  onRefresh(): void
}

/**
 * Hola 左侧栏：Logo 区 / 创建新会话区 / 数据资产区 / 工作区，区之间以横向分隔线区分。
 * 工作区右侧提供搜索与配置入口；搜索框支持开合，配置支持分组方式与归档筛选。
 */
export function LeftSider(props: LeftSiderProps): ReactElement {
  // 搜索框默认收起；外部已有关键字时自动展开，保证刷新后状态可恢复。
  const [searchOpen, setSearchOpen] = useState(() => props.query.trim() !== '')
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus()
    }
  }, [searchOpen])

  if (props.collapsed) {
    return (
      <CollapsedRail
        showCollapse={props.showCollapse}
        accountName={props.accountName}
        onToggleCollapse={props.onToggleCollapse}
        onNewChat={props.onNewChat}
        onOpenAssets={props.onOpenAssets}
        onOpenAiProducts={props.onOpenAiProducts}
        onOpenAccount={props.onOpenAccount}
        onOpenSettings={props.onOpenSettings}
      />
    )
  }

  const hasVisibleSessions = props.groups.some((group) => group.sessions.length > 0)
  const visibleCount = props.groups.reduce((total, group) => total + group.sessions.length, 0)

  const openSearch = (): void => setSearchOpen(true)
  const closeSearch = (): void => {
    setSearchOpen(false)
    if (props.query !== '') {
      props.onQueryChange('')
    }
  }

  /** 回车选中首个可见会话，Esc 关闭搜索（对齐 Harness 搜索键盘行为）。 */
  const firstVisibleSessionId = (): string | null => {
    for (const group of props.groups) {
      if (group.sessions.length > 0 && group.sessions[0] !== undefined) {
        return group.sessions[0].id
      }
    }
    return null
  }

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !props.selectMode) {
      const first = firstVisibleSessionId()
      if (first !== null) {
        event.preventDefault()
        props.onSelect(first)
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeSearch()
    }
  }

  return (
    <div className="flex h-full w-full flex-col px-2 pb-2">
      {/* 品牌行：logo + 字标 + 折叠，对齐 Harness 的 28px 图标按钮与紧凑留白。 */}
      <div className="flex h-14 items-center gap-2 px-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-foreground text-[13px] font-semibold tracking-[-0.02em] text-background">
          H
        </span>
        <Brand className="text-[15px] font-semibold tracking-[-0.02em]" />
        {props.showCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto size-7 rounded-[8px] text-muted-foreground/80"
                aria-label="收起侧边栏"
                onClick={props.onToggleCollapse}
              >
                <PanelLeftClose />
              </Button>
            </TooltipTrigger>
            <TooltipContent>收起侧边栏</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* 新会话：白色药丸（38px、12 圆角、0.5px 描边），内容居中。 */}
      <div className="px-1 pt-1 pb-2">
        <button
          type="button"
          className="flex h-[38px] w-full items-center justify-center gap-1.5 rounded-[12px] border-[0.5px] border-black/12 bg-card text-[14px] text-foreground transition-colors hover:bg-accent dark:border-white/16 dark:bg-[#43454a]"
          onClick={props.onNewChat}
        >
          <Plus className="size-4 text-muted-foreground" />
          新对话
        </button>
      </div>

      {/* 数据资产：与 Harness 导航行同高同圆角（32px / 12px），标签 14px 常规字重。 */}
      <div className="pb-2">
        <div className="flex h-5 items-center px-2.5 text-[14px] text-muted-foreground">
          数据资产
        </div>
        <button
          type="button"
          className="flex h-8 w-full items-center gap-1.5 rounded-[12px] px-2.5 text-[14px] text-foreground transition-colors hover:bg-accent"
          onClick={props.onOpenAssets}
        >
          <Blocks className="size-4 text-muted-foreground" />
          扩展管理
          <span className="ml-auto text-[11px] text-muted-foreground">Agents / Skills / MCP</span>
        </button>
        <button
          type="button"
          className="flex h-8 w-full items-center gap-1.5 rounded-[12px] px-2.5 text-[14px] text-foreground transition-colors hover:bg-accent"
          onClick={props.onOpenAiProducts}
        >
          <Sparkles className="size-4 text-muted-foreground" />
          探索 AI 产品
          <span className="ml-auto text-[11px] text-muted-foreground">即将上线</span>
        </button>
      </div>

      {/* 工作区：搜索激活时输入框占据整行区头，关闭后还原标题与操作区。 */}
      <div className="flex min-h-0 flex-1 flex-col pt-2">
        <div className="flex h-8 items-center gap-1 px-2.5">
          {searchOpen ? (
            <>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  ref={searchInputRef}
                  value={props.query}
                  onChange={(event) => props.onQueryChange(event.target.value)}
                  placeholder="搜索会话"
                  aria-label="搜索会话"
                  onKeyDown={onSearchKeyDown}
                  className="h-8 w-full rounded-[12px] border border-transparent bg-secondary/60 pl-9 pr-3 text-[14px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-border focus:bg-card"
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 text-muted-foreground/70"
                aria-label="关闭搜索"
                onClick={closeSearch}
              >
                <X className="size-3.5" />
              </Button>
            </>
          ) : (
            <>
              <span className="text-[14px] text-muted-foreground">
                工作区
                <span className="ml-1.5">{visibleCount}</span>
              </span>
              <div className="ml-auto flex items-center">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-[8px] text-muted-foreground/80"
                      aria-label="刷新会话"
                      onClick={props.onRefresh}
                      disabled={props.loading}
                    >
                      <RefreshCw className={cn(props.loading && 'animate-spin')} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>刷新</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-[8px] text-muted-foreground/80"
                      aria-label="搜索会话"
                      onClick={openSearch}
                    >
                      <Search />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>搜索会话</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-[8px] text-muted-foreground/80"
                      aria-label="新增工作区"
                      onClick={props.onCreateProject}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>新增工作区</TooltipContent>
                </Tooltip>
                <WorkspaceMenu
                  open={props.viewMenuOpen}
                  onOpenChange={props.onViewMenuOpen}
                  view={props.view}
                  onViewChange={props.onViewChange}
                  archiveFilter={props.archiveFilter}
                  onArchiveFilterChange={props.onArchiveFilterChange}
                  sessions={props.sessions}
                  selectMode={props.selectMode}
                  onToggleSelectMode={props.onToggleSelectMode}
                  onCreateProject={props.onCreateProject}
                />
              </div>
            </>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
          {!hasVisibleSessions ? (
            <div className="mt-8 space-y-3 px-4 text-center text-sm text-muted-foreground">
              <div>
                {props.query.trim() === ''
                  ? props.archiveFilter === 'archived'
                    ? '还没有已归档会话'
                    : '还没有会话'
                  : '没有匹配的会话'}
              </div>
              {props.query.trim() === '' && props.archiveFilter === 'archived' && (
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => props.onArchiveFilterChange('active')}
                >
                  查看其他会话
                </Button>
              )}
            </div>
          ) : props.view === 'project' ? (
            <>
              {props.groups.some((group) => group.key === 'ungrouped') && (
                <ProjectGroup
                  key="ungrouped"
                  groupKey="ungrouped"
                  label="默认工作区"
                  path={null}
                  sessions={props.groups.find((group) => group.key === 'ungrouped')!.sessions}
                  collapsed={props.collapsedProjects.has('ungrouped')}
                  showAll={props.expandedSessions.has('ungrouped')}
                  selectedId={props.selectedId}
                  selectMode={props.selectMode}
                  checked={props.checked}
                  onToggle={() => props.onToggleProject('ungrouped')}
                  onToggleShowAll={() => props.onToggleSessionExpanded('ungrouped')}
                  onNewChat={() => props.onNewChat()}
                  active={props.selectedId !== null}
                  onSelect={props.onSelect}
                  onCheck={props.onCheck}
                  onRenameSession={props.onRenameSession}
                  onCopySession={props.onCopySession}
                  onArchiveSession={props.onArchiveSession}
                  onUnarchiveSession={props.onUnarchiveSession}
                  onDeleteSession={props.onDeleteSession}
                />
              )}
              {props.groups
                .filter((group) => group.key !== 'ungrouped')
                .map((group) => (
                  <ProjectGroup
                    key={group.key}
                    groupKey={group.key}
                    label={group.label}
                    path={group.path}
                    sessions={group.sessions}
                    collapsed={props.collapsedProjects.has(group.key)}
                    showAll={props.expandedSessions.has(group.key)}
                    selectedId={props.selectedId}
                    selectMode={props.selectMode}
                    checked={props.checked}
                    project={
                      group.projectId === null
                        ? undefined
                        : props.projects.find((item) => item.id === group.projectId)
                    }
                    onToggle={() => props.onToggleProject(group.key)}
                    onToggleShowAll={() => props.onToggleSessionExpanded(group.key)}
                    onNewChat={() =>
                      group.projectId !== null && props.onNewChatInProject(group.projectId)
                    }
                    active={group.sessions.some((item) => item.id === props.selectedId)}
                    onRenameProject={() => {
                      const project =
                        group.projectId === null
                          ? undefined
                          : props.projects.find((item) => item.id === group.projectId)
                      if (project !== undefined) props.onRenameProject(project)
                    }}
                    onEditProject={() => {
                      const project =
                        group.projectId === null
                          ? undefined
                          : props.projects.find((item) => item.id === group.projectId)
                      if (project !== undefined) props.onEditProject(project)
                    }}
                    onDeleteProject={() => {
                      const project =
                        group.projectId === null
                          ? undefined
                          : props.projects.find((item) => item.id === group.projectId)
                      if (project !== undefined) props.onDeleteProject(project)
                    }}
                    onSelect={props.onSelect}
                    onCheck={props.onCheck}
                    onRenameSession={props.onRenameSession}
                    onCopySession={props.onCopySession}
                    onArchiveSession={props.onArchiveSession}
                    onUnarchiveSession={props.onUnarchiveSession}
                    onDeleteSession={props.onDeleteSession}
                  />
                ))}
            </>
          ) : (
            props.groups.map((group) => (
              <div key={group.key} className="mb-1 flex flex-col gap-[2px]">
                {group.sessions.map((item) => (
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
              </div>
            ))
          )}
        </div>

        {props.selectMode && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-muted px-2 py-1.5 text-xs">
            <div className="flex items-center gap-1 text-muted-foreground">
              已选 {props.checked.size} 项
              <Button variant="link" size="sm" className="h-auto p-0" onClick={props.onSelectAll}>
                {props.checked.size === props.sessions.length ? '取消全选' : '全选'}
              </Button>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" onClick={props.onToggleSelectMode}>
                完成
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={props.checked.size === 0}
                onClick={props.onDeleteChecked}
              >
                删除
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-1 flex h-11 items-center gap-1 border-t border-border px-0.5 pt-1">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-accent"
          onClick={props.onOpenAccount}
        >
          <Avatar className="size-6">
            <AvatarFallback>
              <User className="size-3.5" />
            </AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[14px]">{props.accountName}</span>
            <span className="truncate text-[11px] text-muted-foreground">{props.email}</span>
          </span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="设置" onClick={props.onOpenSettings}>
              <Settings />
            </Button>
          </TooltipTrigger>
          <TooltipContent>设置</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
