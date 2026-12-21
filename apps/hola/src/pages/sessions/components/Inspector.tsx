/**
 * @name Inspector.tsx
 * @description 会话属性抽屉内容：状态、工作区目录、模型、成员、附件与底部操作。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement, ReactNode } from 'react'

import {
  Archive,
  Copy,
  FileText,
  Folder,
  Image as ImageIcon,
  Link as LinkIcon,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
  User,
  Bot,
} from 'lucide-react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Separator } from '@widget/ui/separator'
import { cx } from '@widget/lib/cx'
import type { AgentItem } from '@widget/api/interface/assets'
import type { ProjectItem } from '@widget/api/interface/projects'
import type { SessionDetail, SessionItem, SubagentSummary } from '@widget/api/interface/sessions'
import { useProviders } from '@pages/sessions/module/data/provider-store'
import { sessionModelView, sessionStatusView } from '@pages/sessions/lib/session-content'
import { KIND_LABELS } from '@pages/sessions/lib/ui-text'
import { isManagedWorkspace } from '@pages/sessions/lib/workspace'
import styles from '@pages/sessions/components/Inspector.module.css'

/** 会话属性抽屉内容：状态、工作区目录、模型、成员、附件与底部操作。 */
export function Inspector(props: {
  session: SessionItem | null
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  subagents?: readonly SubagentSummary[]
  onConfig: () => void
  onArchive: () => void
  onDelete: () => void
  onCopy: () => void
  onNewChat: () => void
}): ReactElement {
  if (props.session === null) {
    return (
      <div className={`wgt-Inspector ${styles.empty}`}>
        <div className={styles.emptyLabel}>会话属性</div>
        <div className={styles.emptyHint}>选择一个会话查看属性</div>
        <Button variant="outline" className={styles.emptyAction} onClick={props.onNewChat}>
          <Plus />
          新对话
        </Button>
      </div>
    )
  }

  const session = props.session
  const { providers } = useProviders()
  const status = sessionStatusView(session.status)
  const model = sessionModelView(session, providers)
  const project = props.projects.find((item) => item.id === session.projectId)
  const members = (props.detail?.agentIds ?? [])
    .map((id) => props.agents.find((agent) => agent.id === id))
    .filter((agent): agent is AgentItem => agent !== undefined)

  return (
    <div className={`wgt-Inspector ${styles.panel}`}>
      <div className={styles.top}>
        <span className={styles.label}>会话属性</span>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      <div>
        <div className={styles.title}>{session.title}</div>
        <button type="button" className={styles.copyButton} onClick={props.onCopy}>
          <Copy />
          <span>复制会话 ID</span>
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
        <InfoRow label="供应商" value={model.providerLabel} />
        <InfoRow label="模型" value={model.modelLabel} mono />
        {model.isDefault && (
          <span className={styles.mutedText}>跟随默认供应商与模型；可在会话配置中覆盖。</span>
        )}
      </InspectorSection>

      <InspectorSection title="成员" icon={<User />}>
        {members.length === 0 ? (
          <span className={styles.mutedText}>未指定成员</span>
        ) : (
          <div className={styles.members}>
            {members.map((agent) => (
              <Badge key={agent.id} variant="secondary">
                {agent.name}
              </Badge>
            ))}
          </div>
        )}
      </InspectorSection>

      {(props.subagents ?? []).length > 0 && (
        <InspectorSection title="子代理" icon={<Bot />}>
          <ul className={styles.subagents} data-testid="subagent-list">
            {(props.subagents ?? []).map((item) => (
              <li key={item.id} className={styles.subagentRow} data-testid="subagent-item">
                <div className={styles.subagentText}>
                  <span className={styles.subagentTitle}>{item.title}</span>
                  <span className={styles.subagentId}>
                    {item.detail ?? `会话 ${item.id.slice(0, 8)}`}
                  </span>
                </div>
                <Badge
                  variant={
                    item.status === 'running'
                      ? 'secondary'
                      : item.status === 'error'
                        ? 'destructive'
                        : 'outline'
                  }
                  data-testid="subagent-status"
                >
                  {item.status === 'running'
                    ? '运行中'
                    : item.status === 'error'
                      ? '失败'
                      : '已完成'}
                </Badge>
              </li>
            ))}
          </ul>
        </InspectorSection>
      )}

      <InspectorSection title="附件" icon={<Folder />}>
        {props.detail === null || props.detail.attachments.length === 0 ? (
          <span className={styles.mutedText}>暂无附件</span>
        ) : (
          <ul className={styles.attachments}>
            {props.detail.attachments.map((item) => (
              <li key={item.id} className={styles.attachmentRow}>
                {item.kind === 'image' ? (
                  <ImageIcon className={styles.attachmentIcon} aria-hidden="true" />
                ) : item.kind === 'link' ? (
                  <LinkIcon className={styles.attachmentIcon} aria-hidden="true" />
                ) : (
                  <FileText className={styles.attachmentIcon} aria-hidden="true" />
                )}
                {item.kind === 'image' && /^https?:\/\//.test(item.path) ? (
                  <img
                    className={styles.attachmentThumb}
                    src={item.path}
                    alt={item.name}
                    loading="lazy"
                  />
                ) : null}
                <span className={styles.attachmentName}>{item.name}</span>
                <span className={styles.attachmentKind}>{KIND_LABELS[item.kind]}</span>
              </li>
            ))}
          </ul>
        )}
      </InspectorSection>

      <div className={styles.footer}>
        <Button variant="outline" className={styles.footerButton} onClick={props.onConfig}>
          <Settings />
          会话配置
        </Button>
        <Button variant="outline" className={styles.footerButton} onClick={props.onArchive}>
          {session.status === 'active' ? <Archive /> : <RotateCcw />}
          {session.status === 'active' ? '归档会话' : '恢复会话'}
        </Button>
        <Button
          variant="outline"
          className={cx(styles.footerButton, styles.dangerButton)}
          onClick={props.onDelete}
        >
          <Trash2 />
          删除会话
        </Button>
      </div>

      <div className={styles.meta}>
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
  children: ReactNode
}): ReactElement {
  return (
    <section className={styles.section}>
      <div className={styles.sectionTitle}>
        {props.icon}
        {props.title}
      </div>
      {props.children}
    </section>
  )
}

function InfoRow(props: { label: string; value: string; mono?: boolean }): ReactElement {
  return (
    <div className={styles.infoRow}>
      <span className={styles.infoLabel}>{props.label}</span>
      <span
        className={cx(styles.infoValue, props.mono === true && styles.mono)}
        title={props.value}
      >
        {props.value}
      </span>
    </div>
  )
}
