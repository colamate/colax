/**
 * @name SessionPanel.tsx
 * @description 会话浮动面板：展示环境、子代理与后台任务三个分区。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Bot, Folder, ListChecks, X } from 'lucide-react'
import { useEffect, type ReactElement } from 'react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import type { ProjectItem } from '../../../widgets/api/interface/projects'
import type {
  BackgroundJob,
  SessionDetail,
  SessionItem,
  SubagentSummary,
} from '../../../widgets/api/interface/sessions'
import { cx } from '../../../widgets/lib/cx'
import { permissionPresetLabel, type PermissionPresetId } from '../../../common/config/permissions'
import styles from './SessionPanel.module.css'

const JOB_STATUS_LABELS: Record<BackgroundJob['status'], string> = {
  running: '运行中',
  done: '已完成',
  error: '失败',
}

function durationLabel(job: BackgroundJob): string {
  if (job.durationMs === undefined) return '计时中'
  if (job.durationMs < 1000) return `${String(job.durationMs)}ms`
  return `${(job.durationMs / 1000).toFixed(1)}s`
}

/** 会话浮动面板：展示环境、子代理与后台任务三个分区。 */
export function SessionPanel(props: {
  open: boolean
  session: SessionItem | SessionDetail | null
  project: ProjectItem | null
  permission: PermissionPresetId
  subagents: readonly SubagentSummary[]
  jobs: readonly BackgroundJob[]
  onClose: () => void
}): ReactElement | null {
  useEffect(() => {
    if (!props.open) return undefined
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [props.open, props.onClose])

  if (!props.open || props.session === null) return null
  return (
    <aside
      className={cx('wgt-SessionPanel', styles.panel)}
      aria-label="会话面板"
      data-testid="session-panel"
    >
      <div className={styles.header}>
        <span className={styles.title}>会话面板</span>
        <Button variant="ghost" size="iconSm" aria-label="关闭会话面板" onClick={props.onClose}>
          <X />
        </Button>
      </div>

      <section className={styles.section} data-testid="session-panel-environment">
        <div className={styles.sectionTitle}>
          <Folder />
          环境
        </div>
        <div className={styles.metaRow}>
          <span>工作区</span>
          <span className={styles.metaValue} title={props.session.workspaceDir ?? undefined}>
            {props.project?.name ?? props.session.workspaceDir ?? '默认工作区'}
          </span>
        </div>
        <div className={styles.metaRow}>
          <span>权限</span>
          <span className={styles.metaValue}>{permissionPresetLabel(props.permission)}</span>
        </div>
      </section>

      {props.subagents.length > 0 && (
        <section className={styles.section} data-testid="session-panel-subagents">
          <div className={styles.sectionTitle}>
            <Bot />
            子代理 · {props.subagents.length}
          </div>
          {props.subagents.map((item) => (
            <div key={item.id} className={styles.row}>
              <span className={styles.rowLabel}>{item.title}</span>
              <Badge variant={item.status === 'error' ? 'destructive' : 'secondary'}>
                {item.status === 'running' ? '运行中' : item.status === 'error' ? '失败' : '已完成'}
              </Badge>
            </div>
          ))}
        </section>
      )}

      <section className={styles.section} data-testid="session-panel-jobs">
        <div className={styles.sectionTitle}>
          <ListChecks />
          后台任务 · {props.jobs.length}
        </div>
        {props.jobs.length === 0 ? (
          <div className={styles.empty}>暂无后台任务</div>
        ) : (
          props.jobs.map((job) => (
            <div key={job.id} className={styles.job} data-testid="job-item">
              <div className={styles.row}>
                <span className={styles.rowLabel} title={job.label ?? job.name}>
                  {job.label ?? job.name}
                </span>
                <Badge
                  variant={
                    job.status === 'running'
                      ? 'secondary'
                      : job.status === 'error'
                        ? 'destructive'
                        : 'outline'
                  }
                  data-testid="job-status"
                >
                  {JOB_STATUS_LABELS[job.status]}
                </Badge>
              </div>
              <div className={styles.jobMeta}>
                <span>{job.name}</span>
                <span data-testid="job-duration">{durationLabel(job)}</span>
              </div>
              {job.output !== undefined && (
                <details className={styles.output} data-testid="job-output">
                  <summary>查看输出</summary>
                  <pre>{job.output}</pre>
                </details>
              )}
            </div>
          ))
        )}
      </section>
    </aside>
  )
}
