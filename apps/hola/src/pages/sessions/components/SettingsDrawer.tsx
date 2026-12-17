/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { AppWindow, Blocks, Boxes, Info, Plug, Puzzle, UserRound } from 'lucide-react'
import type { ReactElement } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/widgets/ui/dialog'
import { cx } from '@/widgets/lib/cx'
import { APP_VERSION } from '../../../common/config/app-meta'
import type { Account } from '../../../widgets/api/interface/auth'
import type { SettingsTab } from '../interface/types'
import type { Preferences } from '../../../common/config/preferences'
import { AboutPanel } from './settings/AboutPanel'
import { AccountPanel } from './settings/AccountPanel'
import { AppearancePanel } from './settings/AppearancePanel'
import { CapabilitiesPanel } from './settings/CapabilitiesPanel'
import { ExtensionsPanel } from './settings/ExtensionsPanel'
import { ModelPanel } from './settings/ModelPanel'
import { ProgramsPanel } from './settings/ProgramsPanel'
import { ProviderPanel } from './settings/ProviderPanel'
import styles from './SettingsDrawer.module.css'

const TABS: Array<{ key: SettingsTab; label: string; icon: ReactElement }> = [
  { key: 'account', label: '用户中心', icon: <UserRound /> },
  { key: 'appearance', label: '外观主题', icon: <AppWindow /> },
  { key: 'capabilities', label: '对话能力', icon: <Blocks /> },
  { key: 'providers', label: '供应商', icon: <Plug /> },
  { key: 'models', label: '模型管理', icon: <Boxes /> },
  { key: 'extensions', label: '扩展', icon: <Blocks /> },
  { key: 'programs', label: '程序', icon: <Puzzle /> },
  { key: 'about', label: '关于', icon: <Info /> },
]

/**
 * 应用设置弹窗：用户中心、外观主题、供应商、模型管理、扩展入口与预留程序。
 * 页脚常驻当前部署版本，不随标签页切换。
 */
export function SettingsDrawer(props: {
  open: boolean
  tab: SettingsTab
  account: Account | null
  email: string
  preferences: Preferences
  onTabChange(tab: SettingsTab): void
  onClose(): void
  onPreferencesChange(next: Preferences): void
  onOpenAssets(): void
  onProviderSaved?: () => void
  onSignOut(): void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className={cx('wgt-SettingsDrawer', styles.content)}>
        <DialogHeader className={styles.header}>
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>管理账户、外观主题、模型供应商与扩展。</DialogDescription>
        </DialogHeader>
        <div className={styles.layout}>
          <nav className={styles.nav}>
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={cx(
                  styles.navItem,
                  tab.key === 'about' && styles.navAbout,
                  props.tab === tab.key && styles.navItemActive,
                )}
                onClick={() => props.onTabChange(tab.key)}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>
          <div className={styles.body}>
            {props.tab === 'account' && (
              <AccountPanel
                account={props.account}
                email={props.email}
                onSignOut={props.onSignOut}
              />
            )}
            {props.tab === 'appearance' && (
              <AppearancePanel
                preferences={props.preferences}
                onChange={props.onPreferencesChange}
              />
            )}
            {props.tab === 'capabilities' && <CapabilitiesPanel />}
            {props.tab === 'providers' && <ProviderPanel onSaved={props.onProviderSaved} />}
            {props.tab === 'models' && <ModelPanel />}
            {props.tab === 'extensions' && <ExtensionsPanel onOpenAssets={props.onOpenAssets} />}
            {props.tab === 'programs' && <ProgramsPanel />}
            {props.tab === 'about' && <AboutPanel />}
          </div>
        </div>
        <div className={styles.footer}>
          <span>当前部署版本</span>
          <span className={styles.version}>v{APP_VERSION}</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
