/**
 * @name RequirementsPage.tsx
 * @description 需求池与状态看板：筛选、列表/泳道切换、投票与提交需求。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowUp, Plus } from 'lucide-react'

import {
  MODULE_LABELS,
  PLATFORM_LABELS,
  PRIORITY_LABELS,
  REQUIREMENT_BOARD_LANES,
  REQUIREMENT_STATUS_LABELS,
  buildRequirementQuery,
  defaultRequirementFilters,
  formatDateTime,
  groupRequirementsByStatus,
  labelOf,
  requirementStatusTone,
  type RequirementFilterState,
} from '@common/config/labels'
import {
  createRequirement,
  listRequirements,
  toggleVote,
  validateRequirementForm,
  type HubRequirement,
  type ListResponse,
  type RequirementFormValues,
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
import styles from './RequirementsPage.module.css'

function requirementLink(item: HubRequirement) {
  return (
    <a
      className={page.cardLink}
      href={`/requirements/${item.id}`}
      onClick={(event) => {
        event.preventDefault()
        navigate(`/requirements/${item.id}`)
      }}
    >
      {item.title}
    </a>
  )
}

export interface RequirementsPageProps {
  /** 当前用户会话。 */
  user?: UserSession
}

const EMPTY_REQUIREMENT: RequirementFormValues = {
  platform: 'hola',
  module: 'hola',
  title: '',
  description: '',
  priority: 'p2',
}

/**
 * 渲染需求列表与看板，支持匿名浏览、登录后投票与提交。
 *
 * @param props 当前用户会话
 * @returns 需求页面
 */
export function RequirementsPage({ user }: RequirementsPageProps) {
  const [view, setView] = useState<'board' | 'list'>('board')
  const [filters, setFilters] = useState<RequirementFilterState>(defaultRequirementFilters)
  const [result, setResult] = useState<ListResponse<HubRequirement>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | undefined>()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<RequirementFormValues>(EMPTY_REQUIREMENT)
  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>({})
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      setResult(await listRequirements(buildRequirementQuery(filters)))
    } catch (caught) {
      setError(describeApiError(caught))
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => {
    void load()
  }, [load])

  const update = <K extends keyof RequirementFilterState>(
    key: K,
    value: RequirementFilterState[K],
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }))
  }

  const hasFilters =
    filters.platform !== '' ||
    filters.status !== '' ||
    filters.priority !== '' ||
    filters.module !== '' ||
    filters.q !== ''

  const handleVote = async (item: HubRequirement) => {
    if (user === undefined) {
      redirectToUserLogin('/requirements')
      return
    }
    try {
      const response = await toggleVote(item.id)
      setResult((prev) => ({
        ...prev,
        items: prev.items.map((entry) =>
          entry.id === item.id ? { ...entry, voteCount: response.voteCount } : entry,
        ),
      }))
      setNotice({
        tone: 'success',
        text: response.voted ? '已投票支持该需求' : '已取消投票',
      })
    } catch (caught) {
      setNotice({ tone: 'error', text: describeApiError(caught, { pathname: '/requirements' }) })
    }
  }

  const submit = async () => {
    const errors = validateRequirementForm(form)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    setSubmitting(true)
    setNotice(undefined)
    try {
      const { requirement } = await createRequirement({
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
      })
      setShowForm(false)
      setForm(EMPTY_REQUIREMENT)
      setNotice({ tone: 'success', text: '需求已提交，欢迎继续投票与评论' })
      navigate(`/requirements/${requirement.id}`)
    } catch (caught) {
      setNotice({ tone: 'error', text: describeApiError(caught, { pathname: '/requirements' }) })
    } finally {
      setSubmitting(false)
    }
  }

  const lanes = groupRequirementsByStatus(result.items)

  const voteButton = (item: HubRequirement) => (
    <button
      type="button"
      className={styles.voteButton}
      aria-label={`为「${item.title}」投票，当前 ${item.voteCount} 票`}
      onClick={() => void handleVote(item)}
    >
      <ArrowUp size={15} aria-hidden="true" />
      {item.voteCount}
    </button>
  )

  return (
    <div>
      <div className={page.pageHead}>
        <div className={page.titleRow}>
          <h1 className={page.title}>需求看板</h1>
          <p className={page.subtitle}>统一收集 Hola 与 Hub 平台需求，投票、评论并跟踪状态流转。</p>
        </div>
        <div className={page.headActions}>
          <div className={styles.viewToggle} role="group" aria-label="视图切换">
            <button
              type="button"
              className={[styles.viewButton, view === 'board' ? styles.viewActive : ''].join(' ')}
              aria-pressed={view === 'board'}
              onClick={() => setView('board')}
            >
              看板
            </button>
            <button
              type="button"
              className={[styles.viewButton, view === 'list' ? styles.viewActive : ''].join(' ')}
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
            >
              列表
            </button>
          </div>
          <Button
            size="sm"
            onClick={() => {
              if (user === undefined) {
                redirectToUserLogin('/requirements')
                return
              }
              setShowForm(true)
            }}
          >
            <Plus size={16} aria-hidden="true" />
            提交需求
          </Button>
        </div>
      </div>

      {notice === undefined ? null : (
        <div className={page.panel}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <form
        className={page.filterBar}
        aria-label="需求筛选"
        onSubmit={(event) => {
          event.preventDefault()
          void load()
        }}
      >
        <div className={`${page.filterItem} ${page.filterGrow}`}>
          <label htmlFor="req-q">关键词</label>
          <input
            id="req-q"
            type="search"
            value={filters.q}
            placeholder="搜索标题或描述"
            onChange={(event) => update('q', event.target.value)}
          />
        </div>
        <div className={page.filterItem}>
          <label htmlFor="req-platform">平台</label>
          <select
            id="req-platform"
            value={filters.platform}
            onChange={(event) => update('platform', event.target.value)}
          >
            <option value="">全部平台</option>
            {Object.entries(PLATFORM_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={page.filterItem}>
          <label htmlFor="req-status">状态</label>
          <select
            id="req-status"
            value={filters.status}
            onChange={(event) => update('status', event.target.value)}
          >
            <option value="">全部状态</option>
            {Object.entries(REQUIREMENT_STATUS_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={page.filterItem}>
          <label htmlFor="req-priority">优先级</label>
          <select
            id="req-priority"
            value={filters.priority}
            onChange={(event) => update('priority', event.target.value)}
          >
            <option value="">全部优先级</option>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={page.filterItem}>
          <label htmlFor="req-module">模块</label>
          <select
            id="req-module"
            value={filters.module}
            onChange={(event) => update('module', event.target.value)}
          >
            <option value="">全部模块</option>
            {Object.entries(MODULE_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="secondary" size="sm">
          查询
        </Button>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(defaultRequirementFilters())}>
            清除筛选
          </Button>
        )}
      </form>

      {loading ? (
        <Skeleton count={4} />
      ) : error !== undefined ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : result.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? '没有匹配的需求' : '需求池还是空的'}
          description={
            hasFilters ? '可清除筛选条件查看全部需求。' : '提交第一条需求，帮助团队确定下一步方向。'
          }
          actionLabel={hasFilters ? '清除筛选' : '提交需求'}
          onAction={() => {
            if (hasFilters) setFilters(defaultRequirementFilters())
            else if (user === undefined) redirectToUserLogin('/requirements')
            else setShowForm(true)
          }}
        />
      ) : view === 'list' ? (
        <div className={page.list}>
          {result.items.map((item) => (
            <div className={page.listRow} key={item.id} data-testid="requirement-row">
              <div className={page.rowMain}>
                <div className={page.metaRow}>
                  <strong>{requirementLink(item)}</strong>
                  <Badge tone={requirementStatusTone(item.status)}>
                    {labelOf(REQUIREMENT_STATUS_LABELS, item.status)}
                  </Badge>
                  <Badge>{labelOf(PRIORITY_LABELS, item.priority)}</Badge>
                  <Badge>{labelOf(PLATFORM_LABELS, item.platform)}</Badge>
                </div>
                <span className={page.muted}>
                  {labelOf(MODULE_LABELS, item.module)} · {formatDateTime(item.updatedAt)}
                  {item.prdRef === null ? '' : ` · ${item.prdRef}`}
                </span>
              </div>
              <div className={page.rowActions}>{voteButton(item)}</div>
            </div>
          ))}
          <div className={page.pager}>
            <Button
              variant="secondary"
              size="sm"
              disabled={filters.page <= 1}
              onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
            >
              上一页
            </Button>
            <span>
              第 {result.page} 页 · 共 {result.total} 条
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={filters.page * result.pageSize >= result.total}
              onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
            >
              下一页
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.board} data-testid="requirement-board">
          {REQUIREMENT_BOARD_LANES.filter(
            (lane) => filters.status === '' || filters.status === lane,
          ).map((lane) => (
            <section
              className={styles.lane}
              key={lane}
              aria-label={labelOf(REQUIREMENT_STATUS_LABELS, lane)}
            >
              <div className={styles.laneHead}>
                <span>{labelOf(REQUIREMENT_STATUS_LABELS, lane)}</span>
                <span className={styles.laneCount}>{lanes[lane].length}</span>
              </div>
              <div className={styles.laneItems}>
                {lanes[lane].length === 0 ? (
                  <p className={page.muted}>暂无需求</p>
                ) : (
                  lanes[lane].map((item) => (
                    <article
                      className={styles.laneCard}
                      key={item.id}
                      data-testid="requirement-card"
                    >
                      <div className={page.metaRow}>
                        <Badge>{labelOf(PRIORITY_LABELS, item.priority)}</Badge>
                        <Badge>{labelOf(PLATFORM_LABELS, item.platform)}</Badge>
                      </div>
                      <strong>{requirementLink(item)}</strong>
                      <div className={page.metaRow}>
                        <span className={page.muted}>{labelOf(MODULE_LABELS, item.module)}</span>
                        {voteButton(item)}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={showForm}
        title="提交新需求"
        confirmLabel="提交需求"
        loading={submitting}
        onClose={() => setShowForm(false)}
        onConfirm={() => void submit()}
      >
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Field htmlFor="new-req-platform" label="平台">
            <select
              id="new-req-platform"
              value={form.platform}
              onChange={(event) => setForm((prev) => ({ ...prev, platform: event.target.value }))}
            >
              {Object.entries(PLATFORM_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field htmlFor="new-req-module" label="模块">
            <select
              id="new-req-module"
              value={form.module}
              onChange={(event) => setForm((prev) => ({ ...prev, module: event.target.value }))}
            >
              {Object.entries(MODULE_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field htmlFor="new-req-priority" label="优先级">
            <select
              id="new-req-priority"
              value={form.priority}
              onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
            >
              {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field htmlFor="new-req-title" label="标题" error={formErrors.title}>
            <input
              id="new-req-title"
              value={form.title}
              placeholder="4-120 字"
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </Field>
          <Field htmlFor="new-req-desc" label="描述" error={formErrors.description}>
            <textarea
              id="new-req-desc"
              rows={5}
              value={form.description}
              placeholder="说明使用场景与预期效果"
              onChange={(event) =>
                setForm((prev) => ({ ...prev, description: event.target.value }))
              }
            />
          </Field>
        </form>
      </ConfirmDialog>
    </div>
  )
}
