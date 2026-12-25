/**
 * @name settings.tsx
 * @description 设置抽屉分区目录（`settings.section`），顺序与页签排列一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  AppWindow,
  Blocks,
  Boxes,
  CalendarClock,
  Globe,
  Info,
  Plug,
  Puzzle,
  Settings,
  UserRound,
} from 'lucide-react'

import type { PluginDefinition, SettingsSectionContribution } from '@widget/plugins'
import { AboutPanel } from '@pages/sessions/components/settings/AboutPanel'
import { AutomationsPanel } from '@pages/sessions/components/settings/AutomationsPanel'
import { AccountPanel } from '@pages/sessions/components/settings/AccountPanel'
import { AppearancePanel } from '@pages/sessions/components/settings/AppearancePanel'
import { CapabilitiesPanel } from '@pages/sessions/components/settings/CapabilitiesPanel'
import { ExtensionsPanel } from '@pages/sessions/components/settings/ExtensionsPanel'
import { GeneralPanel } from '@pages/sessions/components/settings/GeneralPanel'
import { ModelPanel } from '@pages/sessions/components/settings/ModelPanel'
import { ProgramsPanel } from '@pages/sessions/components/settings/ProgramsPanel'
import { ProviderPanel } from '@pages/sessions/components/settings/ProviderPanel'
import { WebcliPanel } from '@pages/sessions/components/settings/WebcliPanel'

/** 设置抽屉分区目录（`settings.section`），顺序与页签排列一致。 */
export const SETTINGS_SECTIONS: readonly SettingsSectionContribution[] = [
  {
    point: 'settings.section',
    id: 'general',
    label: '通用',
    icon: Settings,
    component: GeneralPanel,
    order: 50,
  },
  {
    point: 'settings.section',
    id: 'account',
    label: '用户中心',
    icon: UserRound,
    component: AccountPanel,
    order: 100,
  },
  {
    point: 'settings.section',
    id: 'appearance',
    label: '外观主题',
    icon: AppWindow,
    component: AppearancePanel,
    order: 200,
  },
  {
    point: 'settings.section',
    id: 'capabilities',
    label: '对话能力',
    icon: Blocks,
    component: CapabilitiesPanel,
    order: 300,
  },
  {
    point: 'settings.section',
    id: 'providers',
    label: '供应商',
    icon: Plug,
    component: ProviderPanel,
    order: 400,
  },
  {
    point: 'settings.section',
    id: 'models',
    label: '模型管理',
    icon: Boxes,
    component: ModelPanel,
    order: 500,
  },
  {
    point: 'settings.section',
    id: 'extensions',
    label: '扩展',
    icon: Blocks,
    component: ExtensionsPanel,
    order: 600,
  },
  {
    point: 'settings.section',
    id: 'automations',
    label: '自动化任务',
    icon: CalendarClock,
    component: AutomationsPanel,
    order: 650,
  },
  {
    point: 'settings.section',
    id: 'webcli',
    label: '浏览器扩展',
    icon: Globe,
    component: WebcliPanel,
    order: 680,
  },
  {
    point: 'settings.section',
    id: 'programs',
    label: '程序',
    icon: Puzzle,
    component: ProgramsPanel,
    order: 700,
  },
  {
    point: 'settings.section',
    id: 'about',
    label: '关于',
    icon: Info,
    component: AboutPanel,
    order: 800,
  },
]

/** 设置插件：把设置分区注册进插件注册表。 */
export const settingsPlugin: PluginDefinition = {
  id: 'hola.sessions.settings',
  activate(context) {
    for (const section of SETTINGS_SECTIONS) {
      context.register('settings.section', section)
    }
  },
}
