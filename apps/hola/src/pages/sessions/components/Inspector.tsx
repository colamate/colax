/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import {
  Archive,
  Copy,
  Folder,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
  User,
} from 'lucide-react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Separator } from '@/widgets/ui/separator'
import { cn } from '@/widgets/lib/cn'
import type { AgentItem } from '../../../widgets/api/interface/assets'
import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type { SessionDetail, SessionItem } from '../../../widgets/api/interface/sessions'
import { KIND_LABELS } from '../lib/ui-text'
import { isManagedWorkspace } from '../lib/workspace'

/**
 * 会话属性抽屉内容：状态、工作区目录、模型、成员、附件与底部操作。
 * 无选中时展示引导，操作区常驻底部。
 */
export function Inspector(props: {
  session: SessionItem | null
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onConfig: () => void
  onArchive: () => void
  onDelete: () => void
  onCopy: () => void
  onNewChat: () => void
}): ReactElement {
  if (props.session === null) {
    return (
      <div className="flex h-full flex-col gap-4 p-4">
        <div className="text-xs font-semibold text-muted-foreground">会话属性</div>
        <div className="mt-12 text-center text-sm text-muted-foreground">选择一个会话查看属性</div>
        <Button variant="outline" className="mt-auto" onClick={props.onNewChat}>
          <Plus />
          新对话
        </Button>
      </div>
    )
  }

  const session = props.session
  const project = props.projects.find((item) => item.id === session.projectId)
  const members = (props.detail?.agentIds ?? [])
    .map((id) => props.agents.find((agent) => agent.id === id))
    .filter((agent): agent is AgentItem => agent !== undefined)

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">会话属性</span>
        <Badge variant={session.status === 'active' ? 'success' : 'outline'}>
          {session.status === 'active' ? '进行中' : '已归档'}
        </Badge>
      </div>

      <div>
        <div className="text-[15px] font-semibold leading-snug">{session.title}</div>
        <button
          type="button"
          className="mt-1 flex w-full items-center gap-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground"
          onClick={props.onCopy}
        >
          <Copy className="size-3 shrink-0" />
          <span className="truncate">复制会话 ID</span>
        </button>
      </div>

      <Separator />
      <InspectorSection title="工作区与目录" icon={<Folder />}>
        <InfoRow label="工作区" value={project?.name ?? '默认工作区'} />
        <InfoRow label="工作区目录" value={project?.path ?? '—'} mono />
        <InfoRow
          label="工作目录"
          value={
            isManagedWorkspace(session.workspaceDir)
              ? '服务端托管目录'
              : (session.workspaceDir ?? '跟随默认目录')
          }
          mono
        />
      </InspectorSection>

      <InspectorSection title="模型" icon={<SlidersHorizontal />}>
        <InfoRow label="供应商" value={session.providerKind ?? '跟随默认'} />
        <InfoRow label="模型" value={session.model ?? '跟随默认'} mono />
      </InspectorSection>

      <InspectorSection title="成员" icon={<User />}>
        {members.length === 0 ? (
          <span className="text-xs text-muted-foreground">未指定成员</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {members.map((agent) => (
              <Badge key={agent.id} variant="secondary">
                {agent.name}
              </Badge>
            ))}
          </div>
        )}
      </InspectorSection>

      <InspectorSection title="附件" icon={<Folder />}>
        {props.detail === null || props.detail.attachments.length === 0 ? (
          <span className="text-xs text-muted-foreground">暂无附件</span>
        ) : (
          <ul className="space-y-1 text-xs">
            {props.detail.attachments.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {KIND_LABELS[item.kind]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </InspectorSection>

      <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3">
        <Button variant="outline" className="justify-start" onClick={props.onConfig}>
          <Settings />
          会话配置
        </Button>
        <Button variant="outline" className="justify-start" onClick={props.onArchive}>
          {session.status === 'active' ? <Archive /> : <RotateCcw />}
          {session.status === 'active' ? '归档会话' : '恢复会话'}
        </Button>
        <Button
          variant="outline"
          className="justify-start text-destructive hover:text-destructive"
          onClick={props.onDelete}
        >
          <Trash2 />
          删除会话
        </Button>
      </div>

      <div className="text-[10px] leading-relaxed text-muted-foreground">
        创建于 {new Date(session.createdAt).toLocaleString('zh-CN')}
        <br />
        更新于 {new Date(session.updatedAt).toLocaleString('zh-CN')}
      </div>
    </div>
  )
}

function InspectorSection(props: {
  title: string
  icon: ReactElement
  children: ReactElement | ReactElement[]
}): ReactElement {
  return (
    <section className="space-y-1.5 border-t border-border pt-3 first:border-t-0">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
        <span className="[&_svg]:size-3.5">{props.icon}</span>
        {props.title}
      </div>
      {props.children}
    </section>
  )
}

function InfoRow(props: { label: string; value: string; mono?: boolean }): ReactElement {
  return (
    <div className="flex gap-2 text-xs leading-5">
      <span className="w-14 shrink-0 text-muted-foreground">{props.label}</span>
      <span
        className={cn('min-w-0 flex-1 truncate', props.mono === true && 'font-mono text-[11px]')}
        title={props.value}
      >
        {props.value}
      </span>
    </div>
  )
}
