/**
 * @name site-content.ts
 * @description 官网内容单一事实源：真实场景、核心能力、双模式、上手流程、下载与常见问题文案。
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

export interface ScenarioStep {
  readonly tool: string
  readonly title: string
  readonly detail: string
}

export interface Scenario {
  readonly id: 'debug' | 'research' | 'routine'
  readonly label: string
  readonly title: string
  readonly prompt: string
  readonly context: string
  readonly before: string
  readonly now: string
  readonly steps: readonly ScenarioStep[]
  readonly outcomeTitle: string
  readonly outcomes: readonly string[]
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
  title: 'Hola · 把工作留在你的工作台里',
  description:
    'Hola 是 Colax 推出的 AI 工作台：在项目里读写文件、运行终端、调用 Skills / MCP / Agent，并把过程留在可回溯的会话里。桌面端支持本地 SQLite 与云端 MySQL 两种存储。',
  webUrl: 'https://hola.colamuse.com',
  hubUrl: 'https://hub.colamuse.com',
  githubUrl: 'https://github.com/colamate/colax',
  releasesUrl: 'https://github.com/colamate/colax/releases',
  latestReleaseUrl: 'https://github.com/colamate/colax/releases/latest',
  nav: [
    { id: 'scenarios', label: '真实场景' },
    { id: 'capabilities', label: '核心能力' },
    { id: 'modes', label: '数据存放' },
    { id: 'workflow', label: '开始使用' },
    { id: 'download', label: '下载' },
    { id: 'faq', label: '常见问题' },
  ],
} as const

export const HERO = {
  eyebrow: 'Hola · AI 工作台',
  titleLines: ['把工作留在', '你的工作台里。'] as const,
  title: '把工作留在你的工作台里。',
  lead: 'Hola 不只回答问题。它在你的项目目录里读写文件、运行终端、调用技能与 MCP，并把每一步过程留成可回溯的会话。',
  primaryAction: { label: '下载桌面端', href: '#download' },
  secondaryAction: { label: '看看真实场景', href: '#scenarios' },
} as const

export const HERO_FACTS = [
  { label: '本地或云端', detail: 'SQLite 或云端 MySQL' },
  { label: '账号统一', detail: '桌面端与网页端共用登录' },
  { label: '多端可用', detail: 'macOS、Windows、Linux 与 Web' },
] as const

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'debug',
    label: '开发排障',
    title: '线上登录偶发超时，先让过程有据可查',
    prompt: '帮我还原登录偶发超时的原因，先别改代码。',
    context: '引用 auth.routes.ts、登录日志与相关测试',
    before: '在终端、编辑器和聊天框之间来回复制日志。',
    now: '引用文件与日志，在同一段会话里复现、定位并确认修改方案。',
    steps: [
      {
        tool: '@ 引用',
        title: '把相关文件和日志带进会话',
        detail: '文件、目录与会话都能直接引用，不必复制粘贴上下文。',
      },
      {
        tool: 'terminal',
        title: '在工作区里搜索、复现、验证',
        detail: '终端命令和搜索结果直接回到会话，排查过程连续不断档。',
      },
      {
        tool: 'Plan',
        title: '先给方案，确认后再修改',
        detail: '计划模式下先生成待审阅文档；写入前还可配置工具审批。',
      },
    ],
    outcomeTitle: '留下一份可复盘的记录',
    outcomes: ['过程轨迹', '终端输出', '变更文件', '权限审批'],
  },
  {
    id: 'research',
    label: '资料研究',
    title: '把散落的材料，收成一份能交付的简报',
    prompt: '读一下 docs 目录，整理出给团队看的简报，先列提纲。',
    context: '引用一个目录、若干 PDF 与网页资料',
    before: '下载资料、切换阅读器，再把摘录粘贴回文档。',
    now: '目录与 PDF 就地引用和预览，边读边写，最后直接导出。',
    steps: [
      {
        tool: '@ 目录',
        title: '资料原地进入上下文',
        detail: '目录可以下钻选择，图片与文档按需预览，不离开当前对话。',
      },
      {
        tool: '/ 技能',
        title: '调用已安装的技能与命令',
        detail: '在扩展管理中启用 Skills、MCP 与 Agent，输入 / 即可调用。',
      },
      {
        tool: '右侧栏',
        title: '边写边看原文与渲染结果',
        detail: 'Markdown、图片、PDF 与内嵌浏览器都在右侧栏，不用来回切窗口。',
      },
    ],
    outcomeTitle: '从输入到交付都在同一屏',
    outcomes: ['Markdown / JSON 导出', '会话分叉对比', '全文搜索', '消息反馈'],
  },
  {
    id: 'routine',
    label: '例程自动化',
    title: '把每周重复的事，交给一条稳定的例程',
    prompt: '每周一早上汇总上周运营数据，整理成周报草稿。',
    context: '设置目标与周期，让这件事自己发生',
    before: '每周手动重复同样的步骤，结果散落在聊天记录里。',
    now: '把目标和周期写进任务，到点执行，过程与结果都留在会话里。',
    steps: [
      {
        tool: 'Goal',
        title: '把目标和边界写清楚',
        detail: '活跃目标会持续注入上下文，长会话也不会跑偏。',
      },
      {
        tool: '自动化',
        title: '按周期触发同一条任务',
        detail: '自动化任务在应用内按预设时间运行，结果记录每次执行。',
      },
      {
        tool: '子代理',
        title: '并行推进，进度在面板里',
        detail: '子代理、后台任务与工具耗时集中展示，不用守着屏幕。',
      },
    ],
    outcomeTitle: '重复的事自动运行，过程随时可回看',
    outcomes: ['自动化任务', '后台任务面板', '子代理活动', '执行记录'],
  },
] as const

export const CAPABILITIES: readonly Capability[] = [
  {
    icon: 'workspace',
    title: '工作区就在会话旁边',
    description:
      '直接读写会话工作区：文件浏览与全文搜索、Markdown / 图片 / PDF 预览、内嵌浏览器与本机终端命令。',
    tag: '工作区',
  },
  {
    icon: 'chat',
    title: '多模型 AI 对话',
    description:
      '在一个会话里切换供应商与模型，按会话调整推理等级、上下文窗口与最大输出，支持流式回复、过程轨迹与消息反馈。',
    tag: '对话',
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
] as const

export const STORAGE_MODE_NOTE =
  '云版本与本地版本使用相互独立的存储，不进行自动迁移或实时双向同步；切换模式前会明确提示，已有数据仍保留在原存储中。'

export const WORKFLOW: readonly WorkflowStep[] = [
  {
    step: '01',
    title: '下载并打开 Hola',
    description: '按系统选择 macOS、Windows 或 Linux 桌面端；也可以直接打开网页版。',
  },
  {
    step: '02',
    title: '决定数据放在哪',
    description: '首次启动选择本地 SQLite 或云端 MySQL，之后可在「关于」设置中查看并切换。',
  },
  {
    step: '03',
    title: '接上你的模型',
    description: '在设置中管理供应商与模型，按会话选择模型、推理等级和输出上限。',
  },
  {
    step: '04',
    title: '开始第一件真实任务',
    description: '用 @ 引用文件或目录，用 / 调用技能与命令，让工作在工作区里完成。',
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
