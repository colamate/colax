/**
 * @name ReviewsPage.tsx
 * @description Hub 审核台：管理员登录、待审/历史队列与审核详情分发。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'

import {
  ASSET_STATUS_LABELS,
  KIND_LABELS,
  REVIEW_STATUS_OPTIONS,
  assetStatusTone,
  formatDateTime,
  labelOf,
} from '@common/config/labels'
import { listReviews, type HubAsset, type ManagerSession } from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { navigate } from '@widget/lib/router'
import { Badge } from '@widget/ui/Badge'
import { Button } from '@widget/ui/Button'
import page from '@widget/ui/Page.module.css'
import { EmptyState, ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import { ManagerLogin } from './ManagerLogin'
import { ReviewDetail } from './ReviewDetail'
import styles from './Reviews.module.css'

export interface ReviewsPageProps {
  /** 当前管理员会话。 */
  manager?: ManagerSession
  /** 审核详情资产 ID。 */
  assetId?: string
  /** 管理员登录成功回调。 */
  onManagerAuthenticated: (session: ManagerSession) => void
}

/**
 * 渲染审核台队列与详情；非管理员展示独立登录入口。
 *
 * @param props 管理员会话、详情 ID 与登录回调
 * @returns 审核台页面
 */
export function ReviewsPage({ manager, assetId, onManagerAuthenticated }: ReviewsPageProps) {
  const [status, setStatus] = useState<string>('pending_review')
  const [items, setItems] = useState<HubAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()

  const load = useCallback(async () => {
    if (manager === undefined) return
    setLoading(true)
    setError(undefined)
    try {
      const result = await listReviews(status)
      setItems(result.items)
    } catch (caught) {
      setError(describeApiError(caught, { pathname: '/reviews' }))
    } finally {
      setLoading(false)
    }
  }, [manager, status])

  useEffect(() => {
    void load()
  }, [load])

  if (manager === undefined) return <ManagerLogin onAuthenticated={onManagerAuthenticated} />
  if (assetId !== undefined) {
    return <ReviewDetail assetId={assetId} onDone={() => void load()} />
  }

  return (
    <div>
      <div className={page.pageHead}>
        <div className={page.titleRow}>
          <h1 className={page.title}>审核台</h1>
          <p className={page.subtitle}>审核通过或驳回资源发布、查看历史决定并下架已发布资源。</p>
        </div>
        <span className={page.muted}>管理员：{manager.email ?? manager.id ?? '已登录'}</span>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="审核状态筛选">
        {REVIEW_STATUS_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={status === option}
            className={[styles.tab, status === option ? styles.active : ''].join(' ')}
            onClick={() => setStatus(option)}
          >
            {labelOf(ASSET_STATUS_LABELS, option)}
          </button>
        ))}
      </div>

      {loading ? (
        <Skeleton count={3} />
      ) : error !== undefined ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="当前队列为空"
          description={`暂无${labelOf(ASSET_STATUS_LABELS, status)}的资源，可切换其他状态查看。`}
        />
      ) : (
        <div className={page.list}>
          {items.map((asset) => (
            <div className={page.listRow} key={asset.id} data-testid="review-row">
              <div className={page.rowMain}>
                <div className={page.metaRow}>
                  <strong>{asset.displayName}</strong>
                  <Badge tone="accent">{labelOf(KIND_LABELS, asset.kind)}</Badge>
                  <Badge tone={assetStatusTone(asset.status)}>
                    {labelOf(ASSET_STATUS_LABELS, asset.status)}
                  </Badge>
                  <span className={page.mono}>v{asset.version}</span>
                </div>
                <span className={page.muted}>
                  {asset.name} · 提交于 {formatDateTime(asset.updatedAt)}
                  {asset.reviewNote === null ? '' : ` · 意见：${asset.reviewNote}`}
                </span>
              </div>
              <Button size="sm" onClick={() => navigate(`/reviews/${asset.id}`)}>
                审核详情
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
