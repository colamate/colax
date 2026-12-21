/**
 * @name session-content.ts
 * @description 会话状态在列表、页头与属性抽屉中的统一表达。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProviderItem } from '../../../widgets/api/interface/providers'
import type { SessionItem, SessionRuntimeState } from '../../../widgets/api/interface/sessions'
import { modelLabel, pickDefaultProvider, resolveModelLabel } from '../../../widgets/lib/model-label'

/** 会话状态在列表、页头与属性抽屉中的统一表达。 */
export interface SessionStatusView {
  readonly label: '进行中' | '已归档'
  readonly variant: 'success' | 'outline'
}

/** 会话实际生效的供应商与模型，供列表、页头与设置共用。 */
export interface SessionModelView {
  readonly providerLabel: string
  readonly modelLabel: string
  /** 供应商 · 模型；未绑定且无默认供应商时为「未配置模型」。 */
  readonly combined: string
  /** 会话未绑定任何供应商/模型，实际跟随默认。 */
  readonly isDefault: boolean
}

type SessionModelSource = Pick<SessionItem, 'providerKind' | 'model'>

/**
 * 状态标签与徽标样式：所有入口使用同一套文案和色调。
 *
 * @param status 会话状态
 * @returns 标签与 Badge variant
 */
export function sessionStatusView(status: SessionItem['status']): SessionStatusView {
  return status === 'active'
    ? { label: '进行中', variant: 'success' }
    : { label: '已归档', variant: 'outline' }
}

/**
 * 解析会话实际使用的供应商/模型，未绑定时回落到默认供应商。
 *
 * @param session 会话的供应商与模型字段
 * @param providers 当前用户供应商目录
 * @returns 供应商名、模型名、组合标签与是否跟随默认
 */
export function sessionModelView(
  session: SessionModelSource,
  providers: readonly ProviderItem[],
): SessionModelView {
  const provider = pickDefaultProvider(
    session.providerKind === null
      ? providers
      : providers.filter((item) => item.kind === session.providerKind),
  )
  const providerLabel =
    provider?.label ??
    (session.providerKind === null
      ? '默认供应商'
      : modelLabel(session.providerKind, null))
  const model = session.model ?? provider?.model ?? null
  return {
    providerLabel,
    modelLabel: model ?? '未配置模型',
    combined: resolveModelLabel(providers, session.providerKind, session.model),
    isDefault: session.providerKind === null && session.model === null,
  }
}

/**
 * 会话列表与属性抽屉共用的时间格式：月/日 时:分。
 *
 * @param value ISO 时间
 * @returns 本地化短时间；非法值返回「—」
 */
export function formatSessionTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * 侧栏相对时间：对齐上游紧凑口径（刚刚 / 5分钟 / 2小时 / 3天 / 2个月 / 1年）。
 *
 * @param value ISO 时间
 * @param now 当前时间戳，供测试注入
 * @returns 相对时间；非法值返回「—」
 */
export function formatRelativeTime(value: string, now: number = Date.now()): string {
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return '—'
  const diff = Math.max(0, now - timestamp)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  const month = 30 * day
  const year = 365 * day
  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)}分钟`
  if (diff < day) return `${Math.floor(diff / hour)}小时`
  if (diff < 30 * day) return `${Math.floor(diff / day)}天`
  if (diff < year) return `${Math.floor(diff / month)}个月`
  return `${Math.floor(diff / year)}年`
}

/**
 * 会话页头副标题：项目 · 实际模型。
 *
 * @param session 会话
 * @param providers 供应商目录
 * @param projectName 项目名；未归属项目时为 null
 * @returns 统一格式的副标题
 */
export function sessionSubtitle(
  session: SessionModelSource,
  providers: readonly ProviderItem[],
  projectName: string | null,
): string {
  return `${projectName ?? '默认工作区'} · ${sessionModelView(session, providers).combined}`
}


/** 会话列表运行时标识；空闲时不渲染任何内容。 */
export interface SessionRuntimeView {
  readonly label: '运行中' | '异常'
  readonly title: string
  readonly tone: 'running' | 'error'
}

/**
 * 运行时标识：列表与详情共用同一文案。
 *
 * @param state 运行时状态；缺省按空闲处理
 * @param lastError 最近一次失败原因
 * @returns 运行中/异常标识，空闲时返回 null
 */
export function sessionRuntimeView(
  state: SessionRuntimeState | undefined,
  lastError: string | null | undefined,
): SessionRuntimeView | null {
  if (state === 'running') {
    return { label: '运行中', title: '正在运行', tone: 'running' }
  }
  if (state === 'error') {
    return {
      label: '异常',
      title:
        lastError === null || lastError === undefined || lastError === ''
          ? '运行异常'
          : `运行异常：${lastError}`,
      tone: 'error',
    }
  }
  return null
}
