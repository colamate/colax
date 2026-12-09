/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Plug, AppWindow, Blocks, Puzzle, UserRound } from 'lucide-react'
import type { ReactElement } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/widgets/ui/dialog'
import { cn } from '@/widgets/lib/cn'
import { APP_VERSION } from '../../../common/config/app-meta'
import type { Account } from '../../../widgets/api/interface/auth'
import type { SettingsTab } from '../interface/types'
import type { Preferences } from '../../../common/config/preferences'
import { AccountPanel } from './settings/AccountPanel'
import { AppearancePanel } from './settings/AppearancePanel'
import { ExtensionsPanel } from './settings/ExtensionsPanel'
import { ProgramsPanel } from './settings/ProgramsPanel'
import { ProviderPanel } from './settings/ProviderPanel'

const TABS: Array<{ key: SettingsTab; label: string; icon: ReactElement }> = [
  { key: 'account', label: '用户中心', icon: <UserRound /> },
  { key: 'appearance', label: '外观和主题', icon: <AppWindow /> },
  { key: 'providers', label: '供应商', icon: <Plug /> },
  { key: 'extensions', label: '扩展', icon: <Blocks /> },
  { key: 'programs', label: '程序', icon: <Puzzle /> },
]

/**
 * 应用设置弹窗：用户中心、外观、供应商、扩展入口与预留程序。
 * 居中弹出，宽度与会话输入框一致（max-w 760px）；扩展管理本身在独立抽屉中打开。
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
  onSignOut(): void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="flex h-[min(640px,85vh)] w-[calc(100%-2rem)] max-w-[760px] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>管理账户、外观、模型供应商与扩展。</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* 导航宽度用固定像素，不随密度主题的 --spacing 缩放，避免紧凑模式下挤压换行。 */}
          <nav className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-border p-3 sm:w-[152px] sm:flex-col sm:border-b-0 sm:border-r">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={cn(
                  'flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm transition-colors [&_svg]:size-4',
                  props.tab === tab.key
                    ? 'bg-accent font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
                onClick={() => props.onTabChange(tab.key)}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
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
            {props.tab === 'providers' && <ProviderPanel />}
            {props.tab === 'extensions' && <ExtensionsPanel onOpenAssets={props.onOpenAssets} />}
            {props.tab === 'programs' && <ProgramsPanel />}
          </div>
        </div>
        {/* 页脚常驻当前部署版本，不随标签页切换，方便确认线上实际版本。 */}
        <div className="flex shrink-0 items-center justify-between border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
          <span>当前部署版本</span>
          <span className="font-mono">v{APP_VERSION}</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
