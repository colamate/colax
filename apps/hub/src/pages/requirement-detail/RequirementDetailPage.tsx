/**
 * @name RequirementDetailPage.tsx
 * @description 需求详情页：投票、评论、管理员状态流转与 PRD 关联。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ArrowUp, Trash2 } from 'lucide-react'

import {
  MODULE_LABELS,
  PLATFORM_LABELS,
  PRIORITY_LABELS,
  REQUIREMENT_STATUS_LABELS,
  formatDateTime,
  labelOf,
  requirementStatusTone,
} from '@common/config/labels'
import {
  createComment,
  deleteRequirement,
  deleteRequirementAdmin,
  getRequirement,
  toggleVote,
  updateRequirementAdmin,
  validateComment,
  validatePrdRef,
  type HubRequirement,
  type ManagerSession,
  type UserSession,
} from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { navigate, redirectToUserLogin } from '@widget/lib/router'
import { Badge } from '@widget/ui/Badge'
import { Button } from '@widget/ui/Button'
import { ConfirmDialog } from '@widget/ui/ConfirmDialog'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'
import page from '@widget/ui/Page.module.css'
import { EmptyState, ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import styles from './RequirementDetailPage.module.css'

export interface RequirementDetailPageProps {
  /** 需求 ID。 */
  id: string
  /** 当前用户会话。 */
  user?: UserSession
  /** 当前管理员会话。 */
  manager?: ManagerSession
}

/**
 * 渲染需求详情与评论时间线；管理员另见状态分诊与 PRD 关联表单。
 *
 * @param props 需求 ID 与身份
 * @returns 需求详情页面
 */
export function RequirementDetailPage({ id, user, manager }: RequirementDetailPageProps) {
  const [requirement, setRequirement] = useState<HubRequirement | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | undefined>()
  const [busy, setBusy] = useState(false)
  const [commentBody, setCommentBody] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [admin, setAdmin] = useState({
    status: 'open',
    priority: 'p2',
    module: 'hola',
    assigneeId: '',
    prdRef: '',
    reason: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      const item = await getRequirement(id)
      setRequirement(item)
      setAdmin({
        status: item.status,
        priority: item.priority,
        module: item.module,
        assigneeId: item.assigneeId ?? '',
        prdRef: item.prdRef ?? '',
        reason: '',
      })
    } catch (caught) {
      setError(describeApiError(caught))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <Skeleton count={2} />
  if (error !== undefined || requirement === undefined) {
    return <ErrorState message={error ?? '需求不存在'} onRetry={() => void load()} />
  }

  const act = async (action: () => Promise<unknown>, success: string, resetForm = false) => {
    setBusy(true)
    setNotice(undefined)
    try {
      await action()
      setNotice({ tone: 'success', text: success })
      if (resetForm) setCommentBody('')
      await load()
    } catch (caught) {
      setNotice({
        tone: 'error',
        text: describeApiError(caught, { pathname: `/requirements/${id}` }),
      })
    } finally {
      setBusy(false)
    }
  }

  const handleVote = () => {
    if (user === undefined) {
      redirectToUserLogin(`/requirements/${id}`)
      return
    }
    void act(() => toggleVote(id), '投票状态已更新')
  }

  const submitComment = () => {
    if (user === undefined) {
      redirectToUserLogin(`/requirements/${id}`)
      return
    }
    const invalid = validateComment(commentBody)
    if (invalid !== undefined) {
      setNotice({ tone: 'error', text: invalid })
      return
    }
    void act(() => createComment(id, { body: commentBody.trim() }), '评论已发布', true)
  }

  const submitAdmin = () => {
    const prdError = validatePrdRef(admin.prdRef)
    if (prdError !== undefined) {
      setNotice({ tone: 'error', text: prdError })
      return
    }
    if (admin.status === 'declined' && admin.reason.trim() === '') {
      setNotice({ tone: 'error', text: '不采纳必须填写原因' })
      return
    }
    void act(
      () =>
        updateRequirementAdmin(id, {
          status: admin.status,
          priority: admin.priority,
          module: admin.module,
          assigneeId: admin.assigneeId.trim() === '' ? null : admin.assigneeId.trim(),
          prdRef: admin.prdRef.trim() === '' ? null : admin.prdRef.trim(),
          ...(admin.reason.trim() === '' ? {} : { reason: admin.reason.trim() }),
        }),
      '需求分诊已更新',
    )
  }

  const canDelete =
    manager !== undefined ||
    (user !== undefined &&
      user.userId === requirement.submitterId &&
      (requirement.status === 'open' || requirement.status === 'declined'))

  return (
    <div>
      <div className={styles.head}>
        <div className={styles.titleGroup}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/requirements')}>
            <ArrowLeft size={15} aria-hidden="true" />
            返回需求看板
          </Button>
          <div className={page.metaRow}>
            <h1 className={styles.title}>{requirement.title}</h1>
            <Badge tone={requirementStatusTone(requirement.status)}>
              {labelOf(REQUIREMENT_STATUS_LABELS, requirement.status)}
            </Badge>
            <Badge>{labelOf(PRIORITY_LABELS, requirement.priority)}</Badge>
            <Badge>{labelOf(PLATFORM_LABELS, requirement.platform)}</Badge>
          </div>
          <div className={page.metaRow}>
            <span>{labelOf(MODULE_LABELS, requirement.module)}</span>
            <span>创建于 {formatDateTime(requirement.createdAt)}</span>
            <span>更新于 {formatDateTime(requirement.updatedAt)}</span>
            {requirement.prdRef !== null && <span className={page.mono}>{requirement.prdRef}</span>}
          </div>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.vote}
            aria-label={`投票支持该需求，当前 ${requirement.voteCount} 票`}
            onClick={handleVote}
          >
            <ArrowUp size={16} aria-hidden="true" />
            {requirement.voteCount} 票
          </button>
          {canDelete && (
            <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={15} aria-hidden="true" />
              删除需求
            </Button>
          )}
        </div>
      </div>

      {notice === undefined ? null : (
        <div className={page.panel}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <section className={page.panel} aria-label="需求描述">
        <h2 className={page.panelTitle}>需求描述</h2>
        <p className={styles.description}>{requirement.description}</p>
      </section>

      <div className={page.panel}>
        <h2 className={page.panelTitle}>评论（{requirement.comments?.length ?? 0}）</h2>
        {user === undefined ? (
          <p className={page.muted}>登录后即可参与评论与投票。</p>
        ) : (
          <div className={styles.commentForm}>
            <label htmlFor="req-comment" className={page.muted}>
              发表评论（1-1000 字）
            </label>
            <textarea
              id="req-comment"
              rows={3}
              value={commentBody}
              placeholder="补充使用场景、实现建议或反馈"
              onChange={(event) => setCommentBody(event.target.value)}
            />
            <div className={page.headActions}>
              <Button size="sm" loading={busy} onClick={submitComment}>
                发表评论
              </Button>
            </div>
          </div>
        )}
        {requirement.comments === undefined || requirement.comments.length === 0 ? (
          <EmptyState title="还没有评论" description="成为第一个参与讨论的人。" />
        ) : (
          <div className={page.list}>
            {requirement.comments.map((item) => (
              <div className={styles.comment} key={item.id}>
                <div className={styles.commentMeta}>
                  <Badge tone={item.authorRole === 'manager' ? 'accent' : 'neutral'}>
                    {item.authorRole === 'manager' ? '管理员' : '用户'}
                  </Badge>
                  <span>{formatDateTime(item.createdAt)}</span>
                </div>
                <p className={styles.commentBody}>{item.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {manager !== undefined && (
        <section className={page.panel} aria-label="管理员分诊">
          <h2 className={page.panelTitle}>管理员分诊与 PRD 关联</h2>
          <div className={styles.adminForm}>
            <Field htmlFor="admin-status" label="状态">
              <select
                id="admin-status"
                value={admin.status}
                onChange={(event) => setAdmin((prev) => ({ ...prev, status: event.target.value }))}
              >
                {Object.entries(REQUIREMENT_STATUS_LABELS).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field htmlFor="admin-priority" label="优先级">
              <select
                id="admin-priority"
                value={admin.priority}
                onChange={(event) =>
                  setAdmin((prev) => ({ ...prev, priority: event.target.value }))
                }
              >
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field htmlFor="admin-module" label="模块">
              <select
                id="admin-module"
                value={admin.module}
                onChange={(event) => setAdmin((prev) => ({ ...prev, module: event.target.value }))}
              >
                {Object.entries(MODULE_LABELS).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field htmlFor="admin-assignee" label="负责人 ID（可选）">
              <input
                id="admin-assignee"
                value={admin.assigneeId}
                onChange={(event) =>
                  setAdmin((prev) => ({ ...prev, assigneeId: event.target.value }))
                }
              />
            </Field>
            <div className={page.spanFull}>
              <Field
                htmlFor="admin-prd"
                label="关联 PRD 路径（可选）"
                hint="匹配 docs/prd/v<semver>_*.md"
              >
                <input
                  id="admin-prd"
                  value={admin.prdRef}
                  placeholder="docs/prd/v0.73.0_Hub管理平台.md"
                  onChange={(event) =>
                    setAdmin((prev) => ({ ...prev, prdRef: event.target.value }))
                  }
                />
              </Field>
            </div>
            <div className={page.spanFull}>
              <Field htmlFor="admin-reason" label="状态变更原因（不采纳必填）">
                <textarea
                  id="admin-reason"
                  rows={2}
                  value={admin.reason}
                  onChange={(event) =>
                    setAdmin((prev) => ({ ...prev, reason: event.target.value }))
                  }
                />
              </Field>
            </div>
          </div>
          <div className={page.headActions}>
            <Button size="sm" loading={busy} onClick={submitAdmin}>
              保存分诊
            </Button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="确认删除该需求？"
        danger
        confirmLabel="删除需求"
        loading={busy}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          void (async () => {
            setBusy(true)
            try {
              if (manager !== undefined) await deleteRequirementAdmin(id)
              else await deleteRequirement(id)
              navigate('/requirements')
            } catch (caught) {
              setNotice({
                tone: 'error',
                text: describeApiError(caught, { pathname: `/requirements/${id}` }),
              })
            } finally {
              setBusy(false)
            }
          })()
        }}
      >
        删除后需求、投票与评论将无法恢复。
      </ConfirmDialog>
    </div>
  )
}
