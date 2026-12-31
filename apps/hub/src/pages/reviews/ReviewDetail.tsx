/**
 * @name ReviewDetail.tsx
 * @description 审核详情：脱敏 manifest、安全提示、通过/驳回意见与下架操作。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Check, ShieldAlert, X } from 'lucide-react'

import {
  ASSET_STATUS_LABELS,
  CATEGORY_LABELS,
  KIND_LABELS,
  SURFACE_LABELS,
  assetStatusTone,
  formatDateTime,
  labelOf,
} from '@common/config/labels'
import {
  SECRET_HINT,
  deprecateAsset,
  getAssetForManager,
  reviewAsset,
  validateComment,
  type HubAsset,
} from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { navigate } from '@widget/lib/router'
import { Badge } from '@widget/ui/Badge'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'
import page from '@widget/ui/Page.module.css'
import { ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import styles from './Reviews.module.css'

export interface ReviewDetailProps {
  /** 待审资产 ID。 */
  assetId: string
  /** 审核或下架完成后的回调。 */
  onDone?: () => void
}

/**
 * 渲染审核详情与审核操作；驳回和下架必须填写原因。
 *
 * @param props 资产 ID 与完成回调
 * @returns 审核详情面板
 */
export function ReviewDetail({ assetId, onDone }: ReviewDetailProps) {
  const [asset, setAsset] = useState<HubAsset | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | undefined>()
  const [comment, setComment] = useState('')
  const [verificationLevel, setVerificationLevel] = useState('verified')
  const [busy, setBusy] = useState(false)
  const [deprecating, setDeprecating] = useState(false)
  const [deprecateReason, setDeprecateReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      setAsset(await getAssetForManager(assetId))
    } catch (caught) {
      setError(describeApiError(caught, { pathname: `/reviews/${assetId}` }))
    } finally {
      setLoading(false)
    }
  }, [assetId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <Skeleton count={2} />
  if (error !== undefined || asset === undefined) {
    return <ErrorState message={error ?? '资产不存在'} onRetry={() => void load()} />
  }

  const decide = async (decision: 'approve' | 'reject') => {
    const trimmed = comment.trim()
    if (decision === 'reject' && trimmed === '') {
      setNotice({ tone: 'error', text: '驳回必须填写审核意见' })
      return
    }
    setBusy(true)
    setNotice(undefined)
    try {
      await reviewAsset(assetId, {
        decision,
        ...(trimmed === '' ? {} : { comment: trimmed }),
        ...(decision === 'approve'
          ? { verificationLevel: verificationLevel as 'official' | 'verified' | 'experimental' }
          : {}),
      })
      setNotice({
        tone: 'success',
        text: decision === 'approve' ? '已通过审核并发布' : '已驳回并通知作者',
      })
      setComment('')
      await load()
      onDone?.()
    } catch (caught) {
      setNotice({
        tone: 'error',
        text: describeApiError(caught, { pathname: `/reviews/${assetId}` }),
      })
    } finally {
      setBusy(false)
    }
  }

  const deprecate = async () => {
    const message = validateComment(deprecateReason)
    if (message !== undefined) {
      setNotice({ tone: 'error', text: '下架必须填写 1-1000 字原因' })
      return
    }
    setBusy(true)
    setNotice(undefined)
    try {
      await deprecateAsset(assetId, deprecateReason.trim())
      setNotice({ tone: 'success', text: '已下架该资产' })
      setDeprecating(false)
      setDeprecateReason('')
      await load()
      onDone?.()
    } catch (caught) {
      setNotice({
        tone: 'error',
        text: describeApiError(caught, { pathname: `/reviews/${assetId}` }),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className={page.pageHead}>
        <div className={page.titleRow}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/reviews')}>
            <ArrowLeft size={15} aria-hidden="true" />
            返回审核队列
          </Button>
          <div className={page.metaRow}>
            <h1 className={page.title}>{asset.displayName}</h1>
            <Badge tone="accent">{labelOf(KIND_LABELS, asset.kind)}</Badge>
            <Badge tone={assetStatusTone(asset.status)}>
              {labelOf(ASSET_STATUS_LABELS, asset.status)}
            </Badge>
          </div>
          <p className={page.subtitle}>{asset.description || '暂无描述'}</p>
        </div>
      </div>

      {notice === undefined ? null : (
        <div className={page.panel}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <div className={styles.detailGrid}>
        <div>
          <section className={page.panel} aria-label="资产信息">
            <dl className={page.metaRow}>
              <span className={page.mono}>{asset.name}</span>
              <span>v{asset.version}</span>
              <span>{labelOf(CATEGORY_LABELS, asset.category)}</span>
              <span>{labelOf(SURFACE_LABELS, asset.surface)}</span>
              <span>更新于 {formatDateTime(asset.updatedAt)}</span>
            </dl>
            {asset.reviewNote !== null && asset.reviewNote !== '' && (
              <Notice tone="warn">历史审核意见：{asset.reviewNote}</Notice>
            )}
          </section>
          <section className={page.panel} aria-label="脱敏 manifest 预览">
            <div className={page.panelHead}>
              <h2 className={page.panelTitle}>Manifest（已脱敏）</h2>
              <span className={page.muted}>{SECRET_HINT}</span>
            </div>
            <pre className={page.codeBlock} data-testid="manifest-preview">
              {JSON.stringify(asset.manifest, null, 2)}
            </pre>
          </section>
        </div>

        <section className={page.panel} aria-label="审核操作">
          <h2 className={page.panelTitle}>审核决定</h2>
          <p className={page.muted}>
            请人工复核 manifest 中的命令、来源地址与敏感配置；密钥仅展示占位符。
          </p>
          <div className={styles.reviewActions}>
            {asset.status === 'pending_review' && (
              <>
                <Field htmlFor="review-level" label="验证等级">
                  <select
                    id="review-level"
                    value={verificationLevel}
                    onChange={(event) => setVerificationLevel(event.target.value)}
                  >
                    <option value="official">官方</option>
                    <option value="verified">已验证</option>
                    <option value="experimental">实验性</option>
                  </select>
                </Field>
                <Field htmlFor="review-comment" label="审核意见（驳回必填）">
                  <textarea
                    id="review-comment"
                    rows={4}
                    value={comment}
                    placeholder="填写通过说明或驳回原因（1-1000 字）"
                    onChange={(event) => setComment(event.target.value)}
                  />
                </Field>
                <div className={styles.actionRow}>
                  <Button loading={busy} onClick={() => void decide('approve')}>
                    <Check size={16} aria-hidden="true" />
                    通过并发布
                  </Button>
                  <Button variant="danger" loading={busy} onClick={() => void decide('reject')}>
                    <X size={16} aria-hidden="true" />
                    驳回
                  </Button>
                </div>
              </>
            )}
            {asset.status === 'published' && !deprecating && (
              <Button variant="danger" size="sm" onClick={() => setDeprecating(true)}>
                <ShieldAlert size={15} aria-hidden="true" />
                下架资产
              </Button>
            )}
            {deprecating && (
              <Field htmlFor="deprecate-reason" label="下架原因">
                <textarea
                  id="deprecate-reason"
                  rows={3}
                  value={deprecateReason}
                  onChange={(event) => setDeprecateReason(event.target.value)}
                />
              </Field>
            )}
            {deprecating && (
              <div className={styles.actionRow}>
                <Button variant="danger" size="sm" loading={busy} onClick={() => void deprecate()}>
                  确认下架
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeprecating(false)}>
                  取消
                </Button>
              </div>
            )}
            {asset.status !== 'pending_review' && asset.status !== 'published' && (
              <p className={page.muted}>当前状态无需审核操作。</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
