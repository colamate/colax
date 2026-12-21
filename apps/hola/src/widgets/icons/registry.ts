/**
 * @name registry.ts
 * @description 注册表项的组件形态：只消费 `className`，尺寸由统一 `<Icon>` 的 CSS 控制。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentType } from 'react'

import type { IconCategory } from '@widget/icons/types'
import {
  ArchiveIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  LogoutIcon,
  MoreIcon,
  PencilIcon,
  PlusIcon,
  RadarIcon,
  RefreshIcon,
  RestoreIcon,
  RowsIcon,
  SearchIcon,
  SettingsSlidersIcon,
  SlidersIcon,
  StopIcon,
  TimerIcon,
  TrashIcon,
  XIcon,
} from '@widget/icons/control-icons'
import {
  FileDiffIcon,
  FileIcon,
  FileTextIcon,
  FileWriteIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  ImageIcon,
  InboxIcon,
  Link2Icon,
  LinkIcon,
  PaperclipIcon,
} from '@widget/icons/file-icons'
import {
  AppWindowIcon,
  BlocksIcon,
  BotIcon,
  BoxesIcon,
  HolaLogoIcon,
  PlugIcon,
  PuzzleIcon,
  SettingsIcon,
  UserIcon,
  UserRoundIcon,
} from '@widget/icons/sys-icons'
import {
  NavAccountIcon,
  NavAssetsIcon,
  NavChatIcon,
  NavMenuIcon,
  NavNewIcon,
  NavPanelIcon,
  NavSettingsIcon,
  NavSidebarCloseIcon,
  NavSidebarOpenIcon,
  NavTrajectoryIcon,
} from '@widget/icons/nav-icons'
import {
  ProviderAnthropicIcon,
  ProviderCustomIcon,
  ProviderDeepseekIcon,
  ProviderOllamaIcon,
  ProviderOpenaiIcon,
  ProviderOpenrouterIcon,
} from '@widget/icons/provider-icons'
import {
  ServiceAudioIcon,
  ServiceChatIcon,
  ServiceEmbeddingIcon,
  ServiceImageIcon,
  ServiceReasoningIcon,
  ServiceVideoIcon,
  ServiceVisionIcon,
} from '@widget/icons/service-icons'
import {
  ErrorIcon,
  HelpIcon,
  InfoIcon,
  LoadingIcon,
  SparklesIcon,
  SuccessIcon,
} from '@widget/icons/status-icons'
import {
  ToolCodeIcon,
  ToolCommandsIcon,
  ToolDefaultIcon,
  ToolEditIcon,
  ToolModelIcon,
  ToolPlanIcon,
  ToolQuestionsIcon,
  ToolReadIcon,
  ToolReadImageIcon,
  ToolReasoningIcon,
  ToolSearchIcon,
  ToolSubagentsIcon,
  ToolWebIcon,
  ToolWriteIcon,
} from '@widget/icons/tool-icons'

/** 注册表项的组件形态：只消费 `className`，尺寸由统一 `<Icon>` 的 CSS 控制。 */
export type IconComponent = ComponentType<{ className?: string }>

/**
 * 全系统图标注册表：`kebab-case` 名到组件的唯一映射。
 *
 * 命名规则：通用图标用短名（`trash`）；供应商 / 服务 /
 * 导航 / 工具类带前缀（`provider-deepseek`、`service-chat`、
 * `nav-menu`、`tool-terminal`），避免跨分类重名。
 */
export const ICONS = {
  file: FileIcon,
  'file-text': FileTextIcon,
  'file-write': FileWriteIcon,
  'file-diff': FileDiffIcon,
  folder: FolderIcon,
  'folder-open': FolderOpenIcon,
  'folder-plus': FolderPlusIcon,
  image: ImageIcon,
  inbox: InboxIcon,
  link: LinkIcon,
  'link-2': Link2Icon,
  paperclip: PaperclipIcon,
  archive: ArchiveIcon,
  plus: PlusIcon,
  pencil: PencilIcon,
  trash: TrashIcon,
  copy: CopyIcon,
  check: CheckIcon,
  x: XIcon,
  search: SearchIcon,
  refresh: RefreshIcon,
  'chevron-down': ChevronDownIcon,
  'chevron-left': ChevronLeftIcon,
  'chevron-right': ChevronRightIcon,
  more: MoreIcon,
  eye: EyeIcon,
  'eye-off': EyeOffIcon,
  logout: LogoutIcon,
  radar: RadarIcon,
  restore: RestoreIcon,
  rows: RowsIcon,
  'settings-sliders': SettingsSlidersIcon,
  sliders: SlidersIcon,
  stop: StopIcon,
  timer: TimerIcon,
  'arrow-up': ArrowUpIcon,
  'arrow-up-right': ArrowUpRightIcon,
  loading: LoadingIcon,
  success: SuccessIcon,
  error: ErrorIcon,
  info: InfoIcon,
  help: HelpIcon,
  sparkles: SparklesIcon,
  'hola-logo': HolaLogoIcon,
  'app-window': AppWindowIcon,
  blocks: BlocksIcon,
  boxes: BoxesIcon,
  plug: PlugIcon,
  puzzle: PuzzleIcon,
  bot: BotIcon,
  settings: SettingsIcon,
  user: UserIcon,
  'user-round': UserRoundIcon,
  'provider-openai': ProviderOpenaiIcon,
  'provider-anthropic': ProviderAnthropicIcon,
  'provider-deepseek': ProviderDeepseekIcon,
  'provider-openrouter': ProviderOpenrouterIcon,
  'provider-ollama': ProviderOllamaIcon,
  'provider-custom': ProviderCustomIcon,
  'service-chat': ServiceChatIcon,
  'service-image': ServiceImageIcon,
  'service-audio': ServiceAudioIcon,
  'service-video': ServiceVideoIcon,
  'service-embedding': ServiceEmbeddingIcon,
  'service-reasoning': ServiceReasoningIcon,
  'service-vision': ServiceVisionIcon,
  'nav-menu': NavMenuIcon,
  'nav-sidebar-open': NavSidebarOpenIcon,
  'nav-sidebar-close': NavSidebarCloseIcon,
  'nav-panel': NavPanelIcon,
  'nav-chat': NavChatIcon,
  'nav-trajectory': NavTrajectoryIcon,
  'nav-settings': NavSettingsIcon,
  'nav-account': NavAccountIcon,
  'nav-assets': NavAssetsIcon,
  'nav-new': NavNewIcon,
  'tool-read': ToolReadIcon,
  'tool-read-image': ToolReadImageIcon,
  'tool-search': ToolSearchIcon,
  'tool-write': ToolWriteIcon,
  'tool-edit': ToolEditIcon,
  'tool-commands': ToolCommandsIcon,
  'tool-code': ToolCodeIcon,
  'tool-web': ToolWebIcon,
  'tool-subagents': ToolSubagentsIcon,
  'tool-plan': ToolPlanIcon,
  'tool-questions': ToolQuestionsIcon,
  'tool-default': ToolDefaultIcon,
  'tool-reasoning': ToolReasoningIcon,
  'tool-model': ToolModelIcon,
} as const satisfies Record<string, IconComponent>

/** 全系统图标名：新增图标必须先在注册表登记，调用方只认这个联合类型。 */
export type IconName = keyof typeof ICONS

/** 全系统图标名列表（调试面板、文档生成用）。 */
export const ALL_ICON_NAMES = Object.keys(ICONS) as IconName[]

/** 分类到图标名的划分：每个图标恰属一类，供文档与巡检使用。 */
export const ICON_CATEGORIES: Record<IconCategory, readonly IconName[]> = {
  file: [
    'file',
    'file-text',
    'file-write',
    'file-diff',
    'folder',
    'folder-open',
    'folder-plus',
    'image',
    'inbox',
    'link',
    'link-2',
    'paperclip',
  ],
  control: [
    'archive',
    'plus',
    'pencil',
    'trash',
    'copy',
    'check',
    'x',
    'search',
    'refresh',
    'chevron-down',
    'chevron-left',
    'chevron-right',
    'more',
    'eye',
    'eye-off',
    'logout',
    'radar',
    'restore',
    'rows',
    'settings-sliders',
    'sliders',
    'stop',
    'timer',
    'arrow-up',
    'arrow-up-right',
  ],
  status: ['loading', 'success', 'error', 'info', 'help', 'sparkles'],
  sys: [
    'hola-logo',
    'app-window',
    'blocks',
    'boxes',
    'plug',
    'puzzle',
    'bot',
    'settings',
    'user',
    'user-round',
  ],
  provider: [
    'provider-openai',
    'provider-anthropic',
    'provider-deepseek',
    'provider-openrouter',
    'provider-ollama',
    'provider-custom',
  ],
  service: [
    'service-chat',
    'service-image',
    'service-audio',
    'service-video',
    'service-embedding',
    'service-reasoning',
    'service-vision',
  ],
  nav: [
    'nav-menu',
    'nav-sidebar-open',
    'nav-sidebar-close',
    'nav-panel',
    'nav-chat',
    'nav-trajectory',
    'nav-settings',
    'nav-account',
    'nav-assets',
    'nav-new',
  ],
  tool: [
    'tool-read',
    'tool-read-image',
    'tool-search',
    'tool-write',
    'tool-edit',
    'tool-commands',
    'tool-code',
    'tool-web',
    'tool-subagents',
    'tool-plan',
    'tool-questions',
    'tool-default',
    'tool-reasoning',
    'tool-model',
  ],
}

/**
 * 查询图标所属分类。
 *
 * @param name 注册表中的图标名
 * @returns 所属分类；未登记时返回 `null`
 */
export function iconCategoryOf(name: IconName): IconCategory | null {
  for (const [category, names] of Object.entries(ICON_CATEGORIES)) {
    if ((names as readonly IconName[]).includes(name)) return category as IconCategory
  }
  return null
}
