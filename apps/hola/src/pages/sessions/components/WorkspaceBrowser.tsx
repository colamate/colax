/**
 * @name WorkspaceBrowser.tsx
 * @description 工作区浏览器属性：搜索、视图菜单、分组列表与选择模式条。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { FolderPlus, Search, X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import { cx } from '@widget/lib/cx'
import type { ProjectItem } from '@widget/api/interface/projects'
import type { SessionItem } from '@widget/api/interface/sessions'
import type { SessionArchiveFilter, SessionView } from '@common/config/preferences'
import type { SessionGroup } from '@widget/lib/session-groups'
import { SessionRow } from '@pages/sessions/components/SessionRow'
import { ProjectGroup } from '@pages/sessions/components/ProjectGroup'
import { WorkspaceMenu } from '@pages/sessions/components/WorkspaceMenu'
import styles from '@pages/sessions/components/LeftSider.module.css'

/** 工作区浏览器属性：搜索、视图菜单、分组列表与选择模式条。 */
export interface WorkspaceBrowserProps {
  sessions: SessionItem[]
  groups: SessionGroup[]
  projects: ProjectItem[]
  query: string
  onQueryChange: (value: string) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  view: SessionView
  archiveFilter: SessionArchiveFilter
  onArchiveFilterChange: (filter: SessionArchiveFilter) => void
  selectedId: string | null
  loading: boolean
  selectMode: boolean
  checked: Set<string>
  viewMenuOpen: boolean
  onViewMenuOpen: (open: boolean) => void
  onViewChange: (view: SessionView) => void
  onNewChat: () => void
  onSelect: (id: string) => void
  onCheck: (id: string, on?: boolean) => void
  onToggleSelectMode: () => void
  onSelectAll: () => void
  onNewChatInProject: (projectId: string) => void
  onDeleteChecked: () => void
  onDeleteSession: (id: string) => void
  onRenameSession: (id: string) => void
  onCopySession: (id: string) => void
  onCopyLinkSession: (id: string) => void
  onPinSession: (id: string) => void
  onUnpinSession: (id: string) => void
  onForkSession: (id: string) => void
  onExportSession: (id: string) => void
  onArchiveSession: (id: string) => void
  onUnarchiveSession: (id: string) => void
  onRenameProject: (project: ProjectItem) => void
  onEditProject: (project: ProjectItem) => void
  onDeleteProject: (project: ProjectItem) => void
  collapsedProjects: Set<string>
  onToggleProject: (key: string) => void
  expandedSessions: Set<string>
  onToggleSessionExpanded: (key: string) => void
  onCreateProject: () => void
  onRefresh: () => void
}

/**
 * 工作区浏览器：区头（内联搜索/视图选项/添加工作区）+ 分组列表 + 选择模式条。
 * 对应上游 ui-workspace 的浏览职责；搜索展开态由外壳持有，便于快捷键与收起栏唤起。
 */
export function WorkspaceBrowser(props: WorkspaceBrowserProps): ReactElement {
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (props.searchOpen) {
      searchInputRef.current?.focus()
    }
  }, [props.searchOpen])

  const hasVisibleSessions = props.groups.some((group) => group.sessions.length > 0)

  const closeSearch = (): void => {
    props.onSearchOpenChange(false)
    if (props.query !== '') {
      props.onQueryChange('')
    }
  }

  const clearSearch = (): void => {
    if (props.query !== '') {
      props.onQueryChange('')
    } else {
      props.onSearchOpenChange(false)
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
    onCopyLinkSession: props.onCopyLinkSession,
    onPinSession: props.onPinSession,
    onUnpinSession: props.onUnpinSession,
    onForkSession: props.onForkSession,
    onExportSession: props.onExportSession,
    onArchiveSession: props.onArchiveSession,
    onUnarchiveSession: props.onUnarchiveSession,
    onDeleteSession: props.onDeleteSession,
  }

  return (
    <div className={cx('wgt-WorkspaceBrowser', styles.workspace)}>
      <div className={cx(styles.header, props.searchOpen && styles.headerSearching)}>
        {props.searchOpen ? (
          <div className={styles.search}>
            <span className={styles.searchIcon} aria-hidden="true">
              <Search />
            </span>
            <input
              ref={searchInputRef}
              value={props.query}
              onChange={(event) => props.onQueryChange(event.target.value)}
              placeholder="搜索会话名称"
              aria-label="搜索会话名称"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={onSearchKeyDown}
              className={styles.searchInput}
            />
            <button
              type="button"
              className={styles.clearButton}
              aria-label={props.query === '' ? '关闭搜索' : '清除搜索'}
              onClick={clearSearch}
            >
              <X />
            </button>
          </div>
        ) : (
          <>
            <span className={styles.headerLabel}>工作区</span>
            <div className={styles.headerActions}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={styles.headerButton}
                    aria-label="搜索会话"
                    onClick={() => props.onSearchOpenChange(true)}
                  >
                    <Search />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>搜索会话 ⌥⌘K</TooltipContent>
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
                onRefresh={props.onRefresh}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={styles.headerButton}
                    aria-label="添加工作区"
                    onClick={props.onCreateProject}
                  >
                    <FolderPlus />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>添加工作区 ⌥⌘O</TooltipContent>
              </Tooltip>
            </div>
          </>
        )}
      </div>

      <div className={styles.list}>
        {!hasVisibleSessions ? (
          <div className={styles.empty}>
            {props.query.trim() === ''
              ? props.archiveFilter === 'archived'
                ? '暂无已归档会话'
                : '暂无会话'
              : '无匹配结果'}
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
                  onCopyLink={props.onCopyLinkSession}
                  onPin={() => props.onPinSession(item.id)}
                  onUnpin={() => props.onUnpinSession(item.id)}
                  onFork={props.onForkSession}
                  onExport={props.onExportSession}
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
  )
}
