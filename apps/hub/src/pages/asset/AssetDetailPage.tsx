/**
 * @name AssetDetailPage.tsx
 * @description 资产详情页：版本历史、脱敏 manifest 预览、安装与作者/管理员操作。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Download, Pencil, Send, ShieldAlert, Trash2 } from 'lucide-react'

import {
  ASSET_STATUS_LABELS,
  CATEGORY_LABELS,
  KIND_LABELS,
  SURFACE_LABELS,
  assetStatusTone,
  formatCount,
  formatDateTime,
  isInstallableOnCloud,
  labelOf,
} from '@common/config/labels'
import {
  SECRET_HINT,
  compareVersions,
  createAssetVersion,
  deleteAsset,
  deprecateAsset,
  getAsset,
  installAsset,
  submitAsset,
  validateManifestText,
  type HubAsset,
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
import { ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import styles from './AssetDetailPage.module.css'

export interface AssetDetailPageProps {
  /** 资产 ID。 */
  id: string
  /** 当前用户会话。 */
  user?: UserSession
  /** 当前管理员会话。 */
  manager?: ManagerSession
}

/**
 * 渲染资产详情、版本与写入口；非公开资产由后端按作者/管理员权限拦截。
 *
 * @param props 资产 ID 与身份
 * @returns 资产详情页面
 */
export function AssetDetailPage({ id, user, manager }: AssetDetailPageProps) {
  const [asset, setAsset] = useState<HubAsset | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | undefined>()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'delete' | 'deprecate' | undefined>()
  const [reason, setReason] = useState('')
  const [showVersionForm, setShowVersionForm] = useState(false)
  const [versionForm, setVersionForm] = useState({ version: '', manifestText: '', changelog: '' })
  const [versionErrors, setVersionErrors] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      setAsset(await getAsset(id))
    } catch (caught) {
      setError(describeApiError(caught))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return <Skeleton count={2} />
  }
  if (error !== undefined || asset === undefined) {
    return <ErrorState message={error ?? '资产不存在或无权查看'} onRetry={() => void load()} />
  }

  const isAuthor = user?.userId === asset.authorId
  const canEdit = isAuthor && (asset.status === 'draft' || asset.status === 'rejected')
  const canInstall =
    asset.status === 'published' && isInstallableOnCloud(asset.surface, asset.manifest)

  const runAction = async (
    action: () => Promise<unknown>,
    successText: string,
    after?: () => void,
  ) => {
    setBusy(true)
    setNotice(undefined)
    try {
      await action()
      setNotice({ tone: 'success', text: successText })
      after?.()
      await load()
    } catch (caught) {
      setNotice({ tone: 'error', text: describeApiError(caught) })
    } finally {
      setBusy(false)
    }
  }

  const handleInstall = () => {
    if (user === undefined) {
      redirectToUserLogin(`/assets/${id}`)
      return
    }
    void runAction(
      () => installAsset(id, { strategy: 'keep_local' }),
      `已安装「${asset.displayName}」到 Hola`,
    )
  }

  const submitVersion = async () => {
    const errors: Record<string, string> = {}
    const nextVersion = versionForm.version.trim()
    const cmp = compareVersions(nextVersion, asset.version)
    if (cmp === undefined) errors.version = '版本号必须符合语义化 x.y.z'
    else if (cmp <= 0) errors.version = `新版本必须高于当前版本 v${asset.version}`
    const checked = validateManifestText(versionForm.manifestText)
    if (checked.error !== undefined) errors.manifest = checked.error
    setVersionErrors(errors)
    if (Object.keys(errors).length > 0 || checked.manifest === undefined) return
    await runAction(
      () =>
        createAssetVersion(id, {
          version: nextVersion,
          manifest: checked.manifest as Record<string, unknown>,
          changelog: versionForm.changelog.trim() || undefined,
        }),
      `已提交 v${nextVersion} 审核`,
      () => {
        setShowVersionForm(false)
        setVersionForm({ version: '', manifestText: '', changelog: '' })
      },
    )
  }

  return (
    <div>
      <div className={styles.head}>
        <div className={styles.titleGroup}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
            <ArrowLeft size={15} aria-hidden="true" />
            返回目录
          </Button>
          <div className={page.metaRow}>
            <h1 className={styles.name}>{asset.displayName}</h1>
            <Badge tone="accent">{labelOf(KIND_LABELS, asset.kind)}</Badge>
            <Badge tone={assetStatusTone(asset.status)}>
              {labelOf(ASSET_STATUS_LABELS, asset.status)}
            </Badge>
          </div>
          <p className={page.subtitle}>{asset.description || '暂无描述'}</p>
        </div>
        <div className={styles.actions}>
          {canInstall && (
            <Button loading={busy} onClick={handleInstall}>
              <Download size={16} aria-hidden="true" />
              安装到 Hola
            </Button>
          )}
          {canEdit && (
            <Button variant="secondary" size="sm" onClick={() => navigate(`/me/assets/${id}/edit`)}>
              <Pencil size={15} aria-hidden="true" />
              编辑
            </Button>
          )}
          {canEdit && (
            <Button
              variant="secondary"
              size="sm"
              loading={busy}
              onClick={() => void runAction(() => submitAsset(id), '已提交审核，等待管理员处理')}
            >
              <Send size={15} aria-hidden="true" />
              提交审核
            </Button>
          )}
          {isAuthor && asset.status === 'published' && (
            <Button variant="secondary" size="sm" onClick={() => setShowVersionForm((v) => !v)}>
              发布新版本
            </Button>
          )}
          {isAuthor && canEdit && (
            <Button variant="danger" size="sm" onClick={() => setConfirm('delete')}>
              <Trash2 size={15} aria-hidden="true" />
              删除草稿
            </Button>
          )}
          {manager !== undefined && asset.status === 'published' && (
            <>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/reviews/${id}`)}>
                进入审核详情
              </Button>
              <Button variant="danger" size="sm" onClick={() => setConfirm('deprecate')}>
                <ShieldAlert size={15} aria-hidden="true" />
                下架
              </Button>
            </>
          )}
        </div>
      </div>

      {notice === undefined ? null : (
        <div className={page.panel}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}
      {asset.reviewNote !== null && asset.reviewNote !== '' && (
        <div className={page.panel}>
          <Notice tone={asset.status === 'rejected' ? 'error' : 'warn'}>
            审核意见：{asset.reviewNote}
          </Notice>
        </div>
      )}

      <section className={page.panel} aria-label="资产信息">
        <div className={styles.fields}>
          <div className={styles.field}>
            <dt>唯一名称</dt>
            <dd className={page.mono}>{asset.name}</dd>
          </div>
          <div className={styles.field}>
            <dt>当前版本</dt>
            <dd className={page.mono}>v{asset.version}</dd>
          </div>
          <div className={styles.field}>
            <dt>运行端</dt>
            <dd>{labelOf(SURFACE_LABELS, asset.surface)}</dd>
          </div>
          <div className={styles.field}>
            <dt>分类</dt>
            <dd>{labelOf(CATEGORY_LABELS, asset.category)}</dd>
          </div>
          <div className={styles.field}>
            <dt>累计安装</dt>
            <dd>{formatCount(asset.installCount)}</dd>
          </div>
          <div className={styles.field}>
            <dt>更新时间</dt>
            <dd>{formatDateTime(asset.updatedAt)}</dd>
          </div>
          {asset.sourceUrl !== null && (
            <div className={styles.field}>
              <dt>来源</dt>
              <dd>
                <a href={asset.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {asset.sourceUrl}
                </a>
              </dd>
            </div>
          )}
        </div>
        <div className={page.chips}>
          {asset.tags.map((tag) => (
            <span className={page.chip} key={tag}>
              #{tag}
            </span>
          ))}
          {asset.capabilities.map((capability) => (
            <span className={page.chip} key={capability}>
              {capability}
            </span>
          ))}
        </div>
      </section>

      <section className={page.panel} aria-label="脱敏 manifest 预览">
        <div className={page.panelHead}>
          <h2 className={page.panelTitle}>Manifest 预览（已脱敏）</h2>
          <span className={page.muted}>{SECRET_HINT}</span>
        </div>
        <pre className={page.codeBlock} data-testid="manifest-preview">
          {JSON.stringify(asset.manifest, null, 2)}
        </pre>
      </section>

      <section className={page.panel} aria-label="版本历史">
        <div className={page.panelHead}>
          <h2 className={page.panelTitle}>版本历史</h2>
        </div>
        {showVersionForm && (
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault()
              void submitVersion()
            }}
          >
            <Field
              htmlFor="version-input"
              label="新版本号"
              error={versionErrors.version}
              hint={`需高于当前版本 v${asset.version}`}
            >
              <input
                id="version-input"
                value={versionForm.version}
                placeholder="例如 1.1.0"
                aria-invalid={versionErrors.version === undefined ? undefined : true}
                onChange={(event) =>
                  setVersionForm((prev) => ({ ...prev, version: event.target.value }))
                }
              />
            </Field>
            <Field htmlFor="version-manifest" label="Manifest JSON" error={versionErrors.manifest}>
              <textarea
                id="version-manifest"
                rows={8}
                className={page.codeBlock}
                value={versionForm.manifestText}
                onChange={(event) =>
                  setVersionForm((prev) => ({ ...prev, manifestText: event.target.value }))
                }
              />
            </Field>
            <Field htmlFor="version-changelog" label="变更说明（可选）">
              <textarea
                id="version-changelog"
                rows={2}
                value={versionForm.changelog}
                onChange={(event) =>
                  setVersionForm((prev) => ({ ...prev, changelog: event.target.value }))
                }
              />
            </Field>
            <div className={styles.actions}>
              <Button type="submit" loading={busy}>
                提交新版本审核
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowVersionForm(false)}>
                取消
              </Button>
            </div>
          </form>
        )}
        <div className={styles.versions}>
          {(asset.versions ?? []).map((item) => (
            <div className={styles.versionRow} key={item.id}>
              <div className={page.rowMain}>
                <strong className={page.mono}>v{item.version}</strong>
                <span className={page.muted}>
                  {item.changelog || '无变更说明'} ·{' '}
                  {formatDateTime(item.publishedAt ?? item.createdAt)}
                </span>
              </div>
              <span className={page.mono} title={item.checksum ?? ''}>
                {item.checksum === null ? '无校验和' : `sha256:${item.checksum.slice(0, 12)}…`}
              </span>
            </div>
          ))}
          {(asset.versions ?? []).length === 0 && <p className={page.muted}>暂无版本记录</p>}
        </div>
      </section>

      <ConfirmDialog
        open={confirm === 'delete'}
        title="确认删除草稿？"
        danger
        confirmLabel="删除草稿"
        loading={busy}
        onClose={() => setConfirm(undefined)}
        onConfirm={() => {
          setConfirm(undefined)
          void (async () => {
            setBusy(true)
            try {
              await deleteAsset(id)
              navigate('/me')
            } catch (caught) {
              setNotice({ tone: 'error', text: describeApiError(caught) })
            } finally {
              setBusy(false)
            }
          })()
        }}
      >
        删除「{asset.displayName}」草稿及其未发布版本，此操作不可恢复。
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'deprecate'}
        title="确认下架资产？"
        danger
        confirmLabel="确认下架"
        loading={busy}
        onClose={() => setConfirm(undefined)}
        onConfirm={() => {
          if (reason.trim() === '') {
            setNotice({ tone: 'error', text: '下架必须填写原因' })
            return
          }
          setConfirm(undefined)
          void runAction(() => deprecateAsset(id, reason.trim()), '已下架该资产')
          setReason('')
        }}
      >
        <Field
          htmlFor="deprecate-reason"
          label="下架原因"
          error={
            reason.trim() === '' && confirm === 'deprecate' ? '请填写 1-1000 字原因' : undefined
          }
        >
          <textarea
            id="deprecate-reason"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="填写下架原因，已安装用户保留现有副本"
          />
        </Field>
      </ConfirmDialog>
    </div>
  )
}
