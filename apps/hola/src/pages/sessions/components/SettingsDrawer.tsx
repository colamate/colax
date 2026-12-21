/**
 * @name SettingsDrawer.tsx
 * @description 应用设置弹窗：页签与内容全部由 `settings.section` 贡献点驱动。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { cx } from '@widget/lib/cx'
import { useContributions } from '@widget/plugins/react'
import { APP_VERSION } from '@common/config/app-meta'
import type { Account } from '@widget/api/interface/auth'
import type { SettingsTab } from '@pages/sessions/interface/types'
import type { Preferences } from '@common/config/preferences'
import styles from '@pages/sessions/components/SettingsDrawer.module.css'

/**
 * 应用设置弹窗：页签与内容全部由 `settings.section` 贡献点驱动。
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
  const sections = useContributions('settings.section')
  const active = sections.find((section) => section.id === props.tab) ?? sections[0]
  const ActiveSection = active?.component

  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className={cx('wgt-SettingsDrawer', styles.content)}>
        <DialogHeader className={styles.header}>
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>管理账户、外观主题、模型供应商与扩展。</DialogDescription>
        </DialogHeader>
        <div className={styles.layout}>
          <nav className={styles.nav}>
            {sections.map((section) => {
              const Icon = section.icon
              return (
                <button
                  key={section.id}
                  type="button"
                  className={cx(
                    styles.navItem,
                    section.id === 'about' && styles.navAbout,
                    props.tab === section.id && styles.navItemActive,
                  )}
                  onClick={() => props.onTabChange(section.id as SettingsTab)}
                >
                  <Icon />
                  {section.label}
                </button>
              )
            })}
          </nav>
          <div className={styles.body}>
            {ActiveSection !== undefined && (
              <ActiveSection
                key={active?.id}
                account={props.account}
                email={props.email}
                preferences={props.preferences}
                onChange={props.onPreferencesChange}
                onSaved={props.onProviderSaved}
                onOpenAssets={props.onOpenAssets}
                onSignOut={props.onSignOut}
              />
            )}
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
