/**
 * @name site-content.ts
 * @description 官网内容单一事实源：能力、双模式、流程、下载与常见问题文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type CapabilityIcon =
  'chat' | 'workspace' | 'extensions' | 'automation' | 'session' | 'safety'

export interface Capability {
  readonly icon: CapabilityIcon
  readonly title: string
  readonly description: string
  readonly tag: string
}

export interface StorageMode {
  readonly id: 'cloud' | 'local'
  readonly eyebrow: string
  readonly title: string
  readonly summary: string
  readonly points: readonly string[]
}

export interface WorkflowStep {
  readonly step: string
  readonly title: string
  readonly description: string
}

export interface DownloadOption {
  readonly id: 'desktop' | 'web'
  readonly title: string
  readonly description: string
  readonly action: string
  readonly href: string
  readonly external: boolean
}

export interface FaqItem {
  readonly question: string
  readonly answer: string
}

export const SITE_NAME = 'Hola'

export const SITE = {
  name: 'Hola',
  title: 'Hola · AI 工作台与智能体协作平台',
  description:
    'Hola 是 Colax 推出的 AI 工作台：多模型对话、工作区文件与终端、Skills / MCP / Agent 扩展，以及桌面云版本与本地 SQLite 双模式。',
  webUrl: 'https://hola.colamuse.com',
  githubUrl: 'https://github.com/colamate/colax',
  releasesUrl: 'https://github.com/colamate/colax/releases',
  latestReleaseUrl: 'https://github.com/colamate/colax/releases/latest',
  nav: [
    { id: 'capabilities', label: '核心能力' },
    { id: 'modes', label: '云与本地' },
    { id: 'workflow', label: '使用流程' },
    { id: 'download', label: '下载与开始' },
    { id: 'faq', label: '常见问题' },
  ],
} as const

export const HERO = {
  eyebrow: 'Hola · 一体化 AI 工作台',
  title: '把 AI 对话、工作区与智能体协作，装进一个安静的工作台。',
  lead: 'Hola 将多模型对话、会话管理、工作区文件、终端与扩展能力放在同一处。桌面端支持云版本与本地版本：会话数据可以统一保存到云端 MySQL，也可以只保存在本机 SQLite，而账号始终使用云端注册与登录。',
  primaryAction: { label: '下载桌面端', href: '#download' },
  secondaryAction: { label: '查看核心能力', href: '#capabilities' },
} as const

export const HERO_POINTS = [
  '多模型与供应商',
  'Skills · MCP · Agent',
  '计划、目标与自动化',
  '云版本 / 本地版本',
] as const

export const CAPABILITIES: readonly Capability[] = [
  {
    icon: 'chat',
    title: '多模型 AI 对话',
    description:
      '在一个会话里切换供应商与模型，按会话调整推理等级、上下文窗口与最大输出，支持流式回复、过程轨迹与消息反馈。',
    tag: '对话',
  },
  {
    icon: 'workspace',
    title: '工作区与右侧栏工具',
    description:
      '直接读写会话工作区：文件浏览与全文搜索、Markdown / 图片 / PDF 预览、内嵌浏览器与本机终端命令。',
    tag: '工作区',
  },
  {
    icon: 'extensions',
    title: 'Skills · MCP · Agent',
    description:
      '通过插件中心管理技能、MCP 服务与智能体；输入 / 唤起命令与技能，使用 @ 引用文件、目录和会话。',
    tag: '扩展',
  },
  {
    icon: 'automation',
    title: '计划、目标与自动化',
    description:
      '用 Plan 模式审阅方案，用 Goal 持续追踪目标，用自动化任务按周期执行提示词，并在会话面板查看后台任务与子代理。',
    tag: '任务',
  },
  {
    icon: 'session',
    title: '完整的会话管理',
    description:
      '会话分叉、编辑重发、置顶、全文搜索、附件上传，以及 Markdown / JSON 导出，把每次协作沉淀为可回溯的记录。',
    tag: '会话',
  },
  {
    icon: 'safety',
    title: '可控的权限与交互',
    description:
      '只读、工作区可写与完全访问三档权限预设；交互式工具审批、代理提问、草稿保存与停止生成都在输入区完成。',
    tag: '安全',
  },
] as const

export const STORAGE_MODES: readonly StorageMode[] = [
  {
    id: 'cloud',
    eyebrow: '云版本',
    title: '会话统一保存在云端 MySQL',
    summary:
      '桌面端与网页端连接同一套云端服务，登录后即可继续历史会话；本机不创建会话 SQLite 数据库。',
    points: [
      '会话、消息、附件与工具记录统一写入云端 MySQL',
      '跨设备继续会话，支持置顶、搜索、导出与分叉',
      '适合需要随时随地访问同一份会话数据的场景',
    ],
  },
  {
    id: 'local',
    eyebrow: '本地版本',
    title: '会话统一保存在本机 SQLite',
    summary:
      '桌面端内置本地运行时，会话数据只写入本机 SQLite；注册与登录仍然只调用云端认证接口，不提供独立本地账号。',
    points: [
      '桌面安装后自动启动本地服务，无需手动运行开发环境',
      '会话、消息、附件与 Harness 会话日志保存在本地 SQLite',
      '云端账号映射到本地用户隔离，退出登录后不泄露他人会话',
    ],
  },
] as const

export const STORAGE_MODE_NOTE =
  '云版本与本地版本使用相互独立的存储，不进行自动迁移或实时双向同步；切换模式前会明确提示，已有数据仍保留在原存储中。'

export const WORKFLOW: readonly WorkflowStep[] = [
  {
    step: '01',
    title: '云端注册或登录',
    description: '网页端与桌面端、云版本与本地版本都使用同一套云端账号体系。',
  },
  {
    step: '02',
    title: '选择云版本或本地版本',
    description: '首次启动桌面端选择存储模式；之后可在「关于」设置中查看状态并切换。',
  },
  {
    step: '03',
    title: '配置模型供应商',
    description: '在设置中管理供应商与模型，按会话选择模型、推理等级和输出上限。',
  },
  {
    step: '04',
    title: '开始对话与协作',
    description: '使用工作区、Skills / MCP / Agent、计划、目标与自动化完成实际任务。',
  },
] as const

export const DOWNLOAD_OPTIONS: readonly DownloadOption[] = [
  {
    id: 'desktop',
    title: 'Hola 桌面端',
    description:
      '通过 GitHub Releases 下载 macOS、Windows 与 Linux 构建包，包含统一桌面版（云/本地双模式）与 Hola Online。本地版本无需手动启动服务。',
    action: '前往 GitHub 下载',
    href: SITE.latestReleaseUrl,
    external: true,
  },
  {
    id: 'web',
    title: 'Hola 网页版',
    description: '无需安装，浏览器直接使用云端版本；登录后同步访问云端会话与工作区能力。',
    action: '打开 Hola 网页版',
    href: SITE.webUrl,
    external: true,
  },
] as const

export const FAQS: readonly FaqItem[] = [
  {
    question: '云版本和本地版本的数据有什么区别？',
    answer:
      '云版本的会话数据统一保存在云端 MySQL；本地版本的会话数据统一保存在本机 SQLite，包括会话元数据、消息事件、附件与 Harness 会话日志。两种存储相互独立，不会自动迁移或实时双向同步。',
  },
  {
    question: '本地版本可以单独注册账号吗？',
    answer:
      '不可以。本地版本不提供独立的本地注册或登录，也不在本地保存密码；注册、登录、刷新与退出都使用云端认证接口。本地运行时会把云端账号映射为本地隔离身份。',
  },
  {
    question: '本地版本需要手动启动 Server 吗？',
    answer:
      '不需要。桌面端会随应用启动本地运行时，自动选择回环端口、初始化 SQLite 并完成健康检查；启动失败或退出应用时会给出状态提示并清理进程。',
  },
  {
    question: '支持哪些模型和扩展？',
    answer:
      'Hola 提供供应商与模型管理，支持多家供应商与兼容接口；扩展侧可管理 Skills、MCP 服务与 Agent，并通过斜杠命令和 @ 引用融入对话。',
  },
  {
    question: '切换模式会删除原有会话吗？',
    answer:
      '不会。切换模式只改变当前使用的存储后端并重新加载界面；云版本与本地版本的数据分别保留在各自存储中，切回原模式仍可查看。',
  },
  {
    question: '网页版也能使用本地 SQLite 吗？',
    answer:
      '不能。网页版保持云端模式，会话统一写入云端 MySQL；本地 SQLite 只由桌面端的本地版本管理。',
  },
] as const

export const FOOTER_NOTE = 'Hola 是 Colax 的 AI 工作台产品。'
