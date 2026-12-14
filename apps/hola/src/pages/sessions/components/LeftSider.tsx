/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type { SessionItem } from '../../../widgets/api/interface/sessions'
import type { SessionArchiveFilter, SessionView } from '../../../common/config/preferences'
import type { SessionGroup } from '../../../widgets/lib/session-groups'
import { assetPanelEntries } from '../lib/sidebar-registry'
import { CollapsedRail } from './CollapsedRail'
import { SidebarShell } from './SidebarShell'
import { AssetNav } from './AssetNav'
import { WorkspaceBrowser } from './WorkspaceBrowser'

/** 左侧栏属性：外壳 + 资产导航 + 工作区浏览器共用同一会话数据源。 */
export interface LeftSiderProps {
  accountName: string
  email: string
  sessions: SessionItem[]
  groups: SessionGroup[]
  projects: ProjectItem[]
  query: string
  onQueryChange: (value: string) => void
  collapsed: boolean
  showCollapse: boolean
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
  onToggleCollapse: () => void
  onSelect: (id: string) => void
  onCheck: (id: string, on?: boolean) => void
  onToggleSelectMode: () => void
  onSelectAll: () => void
  onNewChatInProject: (projectId: string) => void
  onDeleteChecked: () => void
  onDeleteSession: (id: string) => void
  onRenameSession: (id: string) => void
  onCopySession: (id: string) => void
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
  onOpenAssets: () => void
  onOpenAiProducts: () => void
  onOpenSettings: () => void
  onOpenAccount: () => void
  onRefresh: () => void
}

/**
 * Hola 左侧栏：外壳（品牌/新建/账户）+ 数据资产导航 + 工作区浏览器。
 * 本组件只做组装与折叠分支，具体渲染下沉到三个子组件。
 */
export function LeftSider(props: LeftSiderProps): ReactElement {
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

  return (
    <SidebarShell
      accountName={props.accountName}
      email={props.email}
      showCollapse={props.showCollapse}
      onToggleCollapse={props.onToggleCollapse}
      onNewChat={props.onNewChat}
      onOpenAccount={props.onOpenAccount}
      onOpenSettings={props.onOpenSettings}
    >
      <AssetNav
        items={assetPanelEntries({
          onOpenAssets: props.onOpenAssets,
          onOpenAiProducts: props.onOpenAiProducts,
        }).filter((item) => item.id !== 'ai-products')}
      />
      <WorkspaceBrowser
        sessions={props.sessions}
        groups={props.groups}
        projects={props.projects}
        query={props.query}
        onQueryChange={props.onQueryChange}
        view={props.view}
        archiveFilter={props.archiveFilter}
        onArchiveFilterChange={props.onArchiveFilterChange}
        selectedId={props.selectedId}
        loading={props.loading}
        selectMode={props.selectMode}
        checked={props.checked}
        viewMenuOpen={props.viewMenuOpen}
        onViewMenuOpen={props.onViewMenuOpen}
        onViewChange={props.onViewChange}
        onNewChat={props.onNewChat}
        onSelect={props.onSelect}
        onCheck={props.onCheck}
        onToggleSelectMode={props.onToggleSelectMode}
        onSelectAll={props.onSelectAll}
        onNewChatInProject={props.onNewChatInProject}
        onDeleteChecked={props.onDeleteChecked}
        onDeleteSession={props.onDeleteSession}
        onRenameSession={props.onRenameSession}
        onCopySession={props.onCopySession}
        onArchiveSession={props.onArchiveSession}
        onUnarchiveSession={props.onUnarchiveSession}
        onRenameProject={props.onRenameProject}
        onEditProject={props.onEditProject}
        onDeleteProject={props.onDeleteProject}
        collapsedProjects={props.collapsedProjects}
        onToggleProject={props.onToggleProject}
        expandedSessions={props.expandedSessions}
        onToggleSessionExpanded={props.onToggleSessionExpanded}
        onCreateProject={props.onCreateProject}
        onRefresh={props.onRefresh}
      />
    </SidebarShell>
  )
}
