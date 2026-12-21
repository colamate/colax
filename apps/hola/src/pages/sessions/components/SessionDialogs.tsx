/**
 * @name SessionDialogs.tsx
 * @description 会话工作台的全部弹层：设置抽屉、属性抽屉、资产面板与各类确认/编辑对话框。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Suspense, lazy, type ReactElement, type ReactNode } from 'react'

import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { Sheet, SheetContent } from '@widget/ui/sheet'
import { Spinner } from '@widget/ui/spinner'
import type { Account } from '@widget/api/interface/auth'
import type { Preferences } from '@common/config/preferences'
import type { useSessionData } from '@pages/sessions/module/data/useSessionData'
import type { useSessionMutations } from '@pages/sessions/module/mutations/useSessionMutations'
import { SettingsDrawer } from '@pages/sessions/components/SettingsDrawer'
import { ProjectDialog } from '@pages/sessions/components/dialogs/ProjectDialog'
import {
  ProjectRenameDialog,
  SessionRenameDialog,
} from '@pages/sessions/components/dialogs/RenameDialogs'
import { AiProductsDialog } from '@pages/sessions/components/dialogs/AiProductsDialog'
import { SessionConfigDialog } from '@pages/sessions/components/dialogs/SessionConfigDialog'
import styles from '@pages/sessions/sessions.module.css'

const Assets = lazy(() =>
  import('@pages/assets/assets').then((module) => ({ default: module.Assets })),
)

/**
 * 会话工作台的全部弹层：设置抽屉、属性抽屉、资产面板与各类确认/编辑对话框。
 * 只负责装配，状态与提交逻辑仍由 `useSessionData` / `useSessionMutations` 提供。
 */
export function SessionDialogs(props: {
  account: Account | null
  authEmail: string
  preferences: Preferences
  onPreferencesChange(next: Preferences): void
  onSignOut(): void
  inspector: ReactNode
  data: ReturnType<typeof useSessionData>
  mutations: ReturnType<typeof useSessionMutations>
}): ReactElement {
  const { data, mutations } = props
  return (
    <>
      <Sheet open={mutations.inspectorOpen} onOpenChange={mutations.setInspectorOpen}>
        <SheetContent
          side="right"
          title="会话属性"
          className={styles.inspectorSheet}
          bodyClassName={styles.sheetBodyFlush}
        >
          {props.inspector}
        </SheetContent>
      </Sheet>

      <SessionRenameDialog
        open={mutations.renameOpen}
        value={mutations.renameValue}
        onValueChange={mutations.setRenameValue}
        onOpenChange={(open) => {
          if (!open) mutations.closeRename()
          else mutations.setRenameOpen(true)
        }}
        onSave={() => void mutations.saveRename()}
      />

      <ProjectDialog
        open={mutations.projectOpen}
        onOpenChange={mutations.setProjectOpen}
        onSubmit={(values) => void mutations.createProject(values)}
      />

      <ProjectDialog
        open={mutations.editingProject !== null}
        initial={mutations.editingProject}
        onOpenChange={(open) => {
          if (!open) mutations.setEditingProject(null)
        }}
        onSubmit={(values) => void mutations.saveProjectEdit(values)}
      />

      <ProjectRenameDialog
        value={mutations.projectRename === null ? null : mutations.projectRename.value}
        onValueChange={(value) =>
          mutations.setProjectRename(
            mutations.projectRename === null ? null : { ...mutations.projectRename, value },
          )
        }
        onOpenChange={(open) => {
          if (!open) mutations.setProjectRename(null)
        }}
        onSave={() => void mutations.saveProjectRename()}
      />

      <AiProductsDialog
        open={mutations.aiProductsOpen}
        onOpenChange={mutations.setAiProductsOpen}
      />

      <SettingsDrawer
        open={mutations.settingsOpen}
        tab={mutations.settingsTab}
        account={props.account}
        email={props.authEmail}
        preferences={props.preferences}
        onTabChange={mutations.setSettingsTab}
        onClose={() => mutations.setSettingsOpen(false)}
        onPreferencesChange={props.onPreferencesChange}
        onProviderSaved={() => mutations.setSettingsOpen(false)}
        onOpenAssets={() => {
          mutations.setSettingsOpen(false)
          mutations.setAssetsOpen(true)
        }}
        onSignOut={() => {
          mutations.setSettingsOpen(false)
          props.onSignOut()
        }}
      />

      <Sheet open={mutations.assetsOpen} onOpenChange={mutations.setAssetsOpen}>
        <SheetContent side="right" title="扩展管理" className={styles.assetsSheet}>
          <Suspense fallback={<Spinner className={styles.assetsLoading} />}>
            {mutations.assetsOpen && <Assets />}
          </Suspense>
        </SheetContent>
      </Sheet>

      <SessionConfigDialog
        open={mutations.configOpen}
        detail={data.detail}
        projects={data.projects}
        agents={data.agents}
        onOpenChange={mutations.setConfigOpen}
        onSaved={(session) => {
          data.setDetail(session)
          void data.load()
        }}
      />

      <ConfirmDialog
        open={mutations.confirm !== null}
        title={mutations.confirm?.title ?? ''}
        description={mutations.confirm?.description}
        confirmText={mutations.confirm?.confirmText}
        onOpenChange={(open) => {
          if (!open) mutations.setConfirm(null)
        }}
        onConfirm={() => void mutations.confirm?.onConfirm()}
      />
    </>
  )
}
