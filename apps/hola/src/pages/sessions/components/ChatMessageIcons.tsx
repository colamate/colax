/**
 * @name ChatMessageIcons.tsx
 * @description 工具类别到图标的映射（与上游按工具类别汇总的展示口径一致）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  CircleAlert,
  CircleCheck,
  Code2,
  FileDiff,
  FilePenLine,
  FileText,
  Globe,
  HelpCircle,
  ListChecks,
  Loader2,
  Search,
  Terminal,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { ReactElement } from 'react'

import type { ToolCategory } from '@widget/lib/chat-turns'
import styles from '@pages/sessions/components/ProcessRows.module.css'

/** 工具类别到图标的映射（与上游按工具类别汇总的展示口径一致）。 */
export const CATEGORY_ICON: Record<ToolCategory, LucideIcon> = {
  read: FileText,
  readImage: FileText,
  search: Search,
  write: FilePenLine,
  edit: FileDiff,
  commands: Terminal,
  code: Code2,
  webSearch: Globe,
  webFetch: Globe,
  subagents: Users,
  plan: ListChecks,
  questions: HelpCircle,
  tools: Wrench,
}

/** 工具执行状态的中文标签。 */
export const STATUS_LABEL = {
  running: '运行中',
  done: '已完成',
  error: '失败',
} as const

/**
 * 按工具类别渲染图标。
 *
 * @param category 工具类别键
 * @param className 可选的透传类名
 */
export function CategoryIcon(props: { category: ToolCategory; className?: string }): ReactElement {
  const Icon = CATEGORY_ICON[props.category]
  return <Icon className={props.className} />
}

/**
 * 工具执行状态点：运行中转圈、失败红标、完成绿勾。
 *
 * @param status 工具状态
 */
export function StatusDot(props: { status: 'running' | 'done' | 'error' }): ReactElement {
  if (props.status === 'running') return <Loader2 className={styles.spinning} />
  if (props.status === 'error') return <CircleAlert className={styles.errorIcon} />
  return <CircleCheck className={styles.doneIcon} />
}
