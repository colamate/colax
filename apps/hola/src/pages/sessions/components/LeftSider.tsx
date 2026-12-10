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
import { cx } from '@/widgets/lib/cx'
import { Brand } from '../../../widgets/module/brand/brand'
import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type { SessionItem } from '../../../widgets/api/interface/sessions'
import type { SessionArchiveFilter, SessionView } from '../../../common/config/preferences'
import type { SessionGroup } from '../../../widgets/lib/session-groups'
import { SessionRow } from './SessionRow'
import { ProjectGroup } from './ProjectGroup'
import { WorkspaceMenu } from './WorkspaceMenu'
import { CollapsedRail } from './CollapsedRail'
import styles from './LeftSider.module.css'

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
 * Hola 左侧栏：品牌行 / 新会话 / 数据资产 / 工作区 / 账户。
 * 搜索激活时输入框占据整行区头，关闭后还原标题与操作区。
 */
export function LeftSider(props: LeftSiderProps): ReactElement {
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

  const closeSearch = (): void => {
    setSearchOpen(false)
    if (props.query !== '') {
      props.onQueryChange('')
    }
  }

  /** 回车选中首个可见会话，Esc 关闭搜索（对齐 Harness 搜索键盘行为）。 */
  const firstVisibleSessionId = (): string | null => {
    for (const group of props.groups) {
      const first = group.sessions[0]
      if (first !== undefined) {
        return first.id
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

  const rowProps = {
    selectedId: props.selectedId,
    selectMode: props.selectMode,
    checked: props.checked,
    onSelect: props.onSelect,
    onCheck: props.onCheck,
    onRenameSession: props.onRenameSession,
    onCopySession: props.onCopySession,
    onArchiveSession: props.onArchiveSession,
    onUnarchiveSession: props.onUnarchiveSession,
    onDeleteSession: props.onDeleteSession,
  }

  return (
    <div className={styles.sider}>
      {/* 品牌行 */}
      <div className={styles.brand}>
        <span className={styles.mark}>H</span>
        <Brand className={styles.brandName} />
        {props.showCollapse && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.collapse}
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

      {/* 新会话 */}
      <div className={styles.newChatRow}>
        <button type="button" className={styles.newChat} onClick={props.onNewChat}>
          <Plus />
          新对话
        </button>
      </div>

      {/* 数据资产 */}
      <div className={styles.assets}>
        <div className={styles.sectionTitle}>数据资产</div>
        <button type="button" className={styles.navRow} onClick={props.onOpenAssets}>
          <Blocks />
          扩展管理
          <span className={styles.navMeta}>Agents / Skills / MCP</span>
        </button>
        <button type="button" className={styles.navRow} onClick={props.onOpenAiProducts}>
          <Sparkles />
          探索 AI 产品
          <span className={styles.navMeta}>即将上线</span>
        </button>
      </div>

      {/* 工作区 */}
      <div className={styles.workspace}>
        <div className={styles.header}>
          {searchOpen ? (
            <>
              <div className={styles.searchWrap}>
                <Search className={styles.searchIcon} />
                <input
                  ref={searchInputRef}
                  value={props.query}
                  onChange={(event) => props.onQueryChange(event.target.value)}
                  placeholder="搜索会话"
                  aria-label="搜索会话"
                  onKeyDown={onSearchKeyDown}
                  className={styles.searchInput}
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                className={styles.headerButton}
                aria-label="关闭搜索"
                onClick={closeSearch}
              >
                <X />
              </Button>
            </>
          ) : (
            <>
              <span className={styles.headerLabel}>
                工作区
                <span className={styles.headerCount}>{visibleCount}</span>
              </span>
              <div className={styles.headerActions}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={styles.headerButton}
                      aria-label="刷新会话"
                      onClick={props.onRefresh}
                      disabled={props.loading}
                    >
                      <RefreshCw className={cx(props.loading && styles.spinning)} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>刷新</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={styles.headerButton}
                      aria-label="搜索会话"
                      onClick={() => setSearchOpen(true)}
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
                      className={styles.headerButton}
                      aria-label="新增工作区"
                      onClick={props.onCreateProject}
                    >
                      <Plus />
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

        <div className={styles.list}>
          {!hasVisibleSessions ? (
            <div className={styles.empty}>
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
                  sessions={props.groups.find((group) => group.key === 'ungrouped')?.sessions ?? []}
                  collapsed={props.collapsedProjects.has('ungrouped')}
                  showAll={props.expandedSessions.has('ungrouped')}
                  active={props.selectedId !== null}
                  onToggle={() => props.onToggleProject('ungrouped')}
                  onToggleShowAll={() => props.onToggleSessionExpanded('ungrouped')}
                  onNewChat={props.onNewChat}
                  {...rowProps}
                />
              )}
              {props.groups
                .filter((group) => group.key !== 'ungrouped')
                .map((group) => {
                  const project =
                    group.projectId === null
                      ? undefined
                      : props.projects.find((item) => item.id === group.projectId)
                  return (
                    <ProjectGroup
                      key={group.key}
                      groupKey={group.key}
                      label={group.label}
                      path={group.path}
                      sessions={group.sessions}
                      collapsed={props.collapsedProjects.has(group.key)}
                      showAll={props.expandedSessions.has(group.key)}
                      project={project}
                      active={group.sessions.some((item) => item.id === props.selectedId)}
                      onToggle={() => props.onToggleProject(group.key)}
                      onToggleShowAll={() => props.onToggleSessionExpanded(group.key)}
                      onNewChat={() => {
                        if (group.projectId !== null) props.onNewChatInProject(group.projectId)
                      }}
                      onRenameProject={() => {
                        if (project !== undefined) props.onRenameProject(project)
                      }}
                      onEditProject={() => {
                        if (project !== undefined) props.onEditProject(project)
                      }}
                      onDeleteProject={() => {
                        if (project !== undefined) props.onDeleteProject(project)
                      }}
                      {...rowProps}
                    />
                  )
                })}
            </>
          ) : (
            props.groups.map((group) => (
              <div key={group.key} className={styles.flatGroup}>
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
          <div className={styles.selectBar}>
            <div className={styles.selectInfo}>
              已选 {props.checked.size} 项
              <Button variant="link" size="sm" onClick={props.onSelectAll}>
                {props.checked.size === props.sessions.length ? '取消全选' : '全选'}
              </Button>
            </div>
            <div className={styles.selectActions}>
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

      {/* 账户 */}
      <div className={styles.account}>
        <button type="button" className={styles.accountButton} onClick={props.onOpenAccount}>
          <Avatar>
            <AvatarFallback>
              <User />
            </AvatarFallback>
          </Avatar>
          <span className={styles.accountText}>
            <span className={styles.accountName}>{props.accountName}</span>
            <span className={styles.accountEmail}>{props.email}</span>
          </span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.settingsButton}
              aria-label="设置"
              onClick={props.onOpenSettings}
            >
              <Settings />
            </Button>
          </TooltipTrigger>
          <TooltipContent>设置</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
