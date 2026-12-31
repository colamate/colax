/**
 * @name LeftSider.tsx
 * @description 左侧栏属性：外壳 + 全局面板导航 + 工作区浏览器共用同一会话数据源。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import type { ProjectItem } from '@widget/api/interface/projects'
import type { SessionItem } from '@widget/api/interface/sessions'
import type { SessionArchiveFilter, SessionView } from '@common/config/preferences'
import type { SessionGroup } from '@widget/lib/session-groups'
import { useContributions } from '@widget/plugins/react'
import type { SceneId } from '@pages/sessions/lib/scene'
import { assetPanelEntries } from '@pages/sessions/lib/sidebar-registry'
import { CollapsedRail } from '@pages/sessions/components/CollapsedRail'
import { SidebarShell } from '@pages/sessions/components/SidebarShell'
import { SceneSwitcher } from '@pages/sessions/components/SceneSwitcher'
import { AssetNav } from '@pages/sessions/components/AssetNav'
import { WorkspaceBrowser } from '@pages/sessions/components/WorkspaceBrowser'

/** 左侧栏属性：外壳 + 全局面板导航 + 工作区浏览器共用同一会话数据源。 */
export interface LeftSiderProps {
  email: string
  scene: SceneId
  onSceneChange: (scene: SceneId) => void
  onOpenTemplates: () => void
  sessions: SessionItem[]
  groups: SessionGroup[]
  projects: ProjectItem[]
  query: string
  onQueryChange: (value: string) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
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
  onOpenAssets: () => void
  onOpenSettings: () => void
  onOpenShortcuts: () => void
  onSignOut: () => void
  onRefresh: () => void
}

/**
 * Hola 左侧栏：外壳（品牌/新建/账户）+ 全局面板入口 + 工作区浏览器。
 * 收起态与展开态共用同一份数据与动作，具体渲染下沉到子组件。
 */
export function LeftSider(props: LeftSiderProps): ReactElement {
  const panels = useContributions('sidebar.panel')
  if (props.collapsed) {
    return (
      <CollapsedRail
        showCollapse={props.showCollapse}
        email={props.email}
        onToggleCollapse={props.onToggleCollapse}
        onNewChat={props.onNewChat}
        onOpenAssets={props.onOpenAssets}
        onOpenTemplates={props.onOpenTemplates}
        onCreateProject={props.onCreateProject}
        onOpenSearch={() => {
          props.onToggleCollapse()
          props.onSearchOpenChange(true)
        }}
        onOpenSettings={props.onOpenSettings}
        onOpenShortcuts={props.onOpenShortcuts}
        onSignOut={props.onSignOut}
      />
    )
  }

  return (
    <SidebarShell
      email={props.email}
      showCollapse={props.showCollapse}
      onToggleCollapse={props.onToggleCollapse}
      onNewChat={props.onNewChat}
      onOpenSettings={props.onOpenSettings}
      onOpenShortcuts={props.onOpenShortcuts}
      onSignOut={props.onSignOut}
    >
      <SceneSwitcher
        scene={props.scene}
        onSceneChange={props.onSceneChange}
        onOpenTemplates={props.onOpenTemplates}
      />
      <AssetNav
        items={assetPanelEntries(
          {
            onOpenAssets: props.onOpenAssets,
            onOpenAiProducts: () => undefined,
          },
          panels,
        ).filter((item) => item.id !== 'ai-products')}
      />
      <WorkspaceBrowser
        sessions={props.sessions}
        groups={props.groups}
        projects={props.projects}
        query={props.query}
        onQueryChange={props.onQueryChange}
        searchOpen={props.searchOpen}
        onSearchOpenChange={props.onSearchOpenChange}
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
        onCopyLinkSession={props.onCopyLinkSession}
        onPinSession={props.onPinSession}
        onUnpinSession={props.onUnpinSession}
        onForkSession={props.onForkSession}
        onExportSession={props.onExportSession}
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
