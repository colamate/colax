/**
 * @name SessionSidebar.tsx
 * @description 工作台左侧栏装配：把会话数据与变更动作映射为 LeftSider 的 props。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import type { useSessionData } from '@pages/sessions/module/data/useSessionData'
import type { useSessionMutations } from '@pages/sessions/module/mutations/useSessionMutations'
import type { SceneId } from '@pages/sessions/lib/scene'
import { LeftSider } from '@pages/sessions/components/LeftSider'

/** 工作台左侧栏装配：把会话数据与变更动作映射为 LeftSider 的 props。 */
export function SessionSidebar(props: {
  authEmail: string
  scene: SceneId
  onSceneChange: (scene: SceneId) => void
  onOpenTemplates: () => void
  data: ReturnType<typeof useSessionData>
  mutations: ReturnType<typeof useSessionMutations>
  mobile: boolean
  onSignOut: () => void
  onOpenShortcuts: () => void
  onExportSession: (id: string) => void
}): ReactElement {
  const { data, mutations } = props
  return (
    <LeftSider
      email={props.authEmail}
      scene={props.scene}
      onSceneChange={props.onSceneChange}
      onOpenTemplates={props.onOpenTemplates}
      sessions={data.sessions}
      groups={data.groups}
      projects={data.projects}
      query={data.searchQuery}
      onQueryChange={data.setSearchQuery}
      searchOpen={data.searchOpen}
      onSearchOpenChange={data.setSearchOpen}
      collapsed={!props.mobile && data.collapsed}
      showCollapse={!props.mobile}
      view={data.view}
      archiveFilter={data.archiveFilter}
      onArchiveFilterChange={data.changeArchiveFilter}
      selectedId={data.selectedId}
      loading={data.loading}
      selectMode={data.selectMode}
      checked={data.checked}
      viewMenuOpen={data.viewMenuOpen}
      onViewMenuOpen={data.setViewMenuOpen}
      onViewChange={data.changeView}
      onNewChat={() => mutations.newChat()}
      onToggleCollapse={data.toggleCollapsed}
      onSelect={mutations.pickSession}
      onCheck={data.toggleCheck}
      onToggleSelectMode={() => {
        data.setSelectMode(!data.selectMode)
        data.setChecked(new Set())
        data.setViewMenuOpen(false)
      }}
      onSelectAll={() =>
        data.setChecked(
          data.checked.size === data.sessions.length
            ? new Set()
            : new Set(data.sessions.map((item) => item.id)),
        )
      }
      onNewChatInProject={(projectId) => {
        const project = data.projects.find((item) => item.id === projectId)
        if (project !== undefined) {
          mutations.newChat(project)
        }
      }}
      onDeleteChecked={() => mutations.confirmDelete([...data.checked])}
      onDeleteSession={(id) => mutations.confirmDelete([id])}
      onRenameSession={(id) => mutations.openRename(id)}
      onCopySession={(id) => mutations.copySessionId(id)}
      onCopyLinkSession={(id) => mutations.copySessionLink(id)}
      onPinSession={(id) => void mutations.pinSession(id, true)}
      onUnpinSession={(id) => void mutations.pinSession(id, false)}
      onForkSession={(id) => void mutations.forkSession(id)}
      onExportSession={props.onExportSession}
      onArchiveSession={(id) => void mutations.archiveSession(id)}
      onUnarchiveSession={(id) => void mutations.unarchiveSession(id)}
      onRenameProject={(project) =>
        mutations.setProjectRename({ id: project.id, value: project.name })
      }
      onEditProject={(project) => mutations.setEditingProject(project)}
      onDeleteProject={(project) => mutations.confirmDeleteProject(project)}
      collapsedProjects={data.collapsedProjects}
      onToggleProject={data.toggleProjectCollapsed}
      expandedSessions={data.expandedSessions}
      onToggleSessionExpanded={data.toggleSessionExpanded}
      onCreateProject={() => {
        data.setViewMenuOpen(false)
        mutations.setProjectOpen(true)
      }}
      onOpenAssets={() => {
        data.setViewMenuOpen(false)
        mutations.setAssetsOpen(true)
        data.setSidebarOpen(false)
      }}
      onOpenSettings={() => mutations.openSettings('account')}
      onOpenShortcuts={props.onOpenShortcuts}
      onSignOut={props.onSignOut}
      onRefresh={() => void data.load()}
    />
  )
}
