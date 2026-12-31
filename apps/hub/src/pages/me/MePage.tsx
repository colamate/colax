/**
 * @name MePage.tsx
 * @description 我的发布与我的安装：草稿/驳回提交审核、版本更新与卸载。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowUpRight, Pencil, Plus, Send, Trash2 } from 'lucide-react'

import {
  ASSET_STATUS_LABELS,
  KIND_LABELS,
  assetStatusTone,
  formatDateTime,
  labelOf,
} from '@common/config/labels'
import {
  listAssets,
  listInstallations,
  submitAsset,
  uninstallInstallation,
  updateInstallation,
  type HubAsset,
  type HubInstallation,
  type UserSession,
} from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { navigate } from '@widget/lib/router'
import { Badge } from '@widget/ui/Badge'
import { Button } from '@widget/ui/Button'
import { ConfirmDialog } from '@widget/ui/ConfirmDialog'
import { Notice } from '@widget/ui/Notice'
import page from '@widget/ui/Page.module.css'
import { EmptyState, ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import styles from './MePage.module.css'

export interface MePageProps {
  /** 当前用户会话。 */
  user?: UserSession
}

/**
 * 渲染个人发布与安装管理；未登录由根组件引导至用户中心。
 *
 * @param props 当前用户会话
 * @returns 我的资产页面
 */
export function MePage({ user }: MePageProps) {
  const [tab, setTab] = useState<'assets' | 'installations'>('assets')
  const [assets, setAssets] = useState<HubAsset[]>([])
  const [installations, setInstallations] = useState<HubInstallation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | undefined>()
  const [busy, setBusy] = useState(false)
  const [uninstallId, setUninstallId] = useState<string | undefined>()
  const [updateItem, setUpdateItem] = useState<HubInstallation | undefined>()
  const [strategy, setStrategy] = useState<'keep_local' | 'overwrite'>('keep_local')

  const load = useCallback(async () => {
    if (user === undefined) return
    setLoading(true)
    setError(undefined)
    try {
      const [assetResult, installResult] = await Promise.all([
        listAssets({ mine: '1', pageSize: 50 }),
        listInstallations(),
      ])
      setAssets(assetResult.items)
      setInstallations(installResult.items)
    } catch (caught) {
      setError(describeApiError(caught, { pathname: '/me', redirectOnUnauthorized: true }))
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true)
    setNotice(undefined)
    try {
      await action()
      setNotice({ tone: 'success', text: success })
      await load()
    } catch (caught) {
      setNotice({ tone: 'error', text: describeApiError(caught, { pathname: '/me' }) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className={page.pageHead}>
        <div className={page.titleRow}>
          <h1 className={page.title}>我的发布与安装</h1>
          <p className={page.subtitle}>管理已发布/草稿资源、审核意见与个人安装版本。</p>
        </div>
        <Button size="sm" onClick={() => navigate('/me/assets/new')}>
          <Plus size={16} aria-hidden="true" />
          新建资源
        </Button>
      </div>

      {notice === undefined ? null : (
        <div className={page.panel}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <div className={styles.tabs} role="tablist" aria-label="我的资产分区">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'assets'}
          className={[styles.tab, tab === 'assets' ? styles.active : ''].join(' ')}
          onClick={() => setTab('assets')}
        >
          我的发布（{assets.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'installations'}
          className={[styles.tab, tab === 'installations' ? styles.active : ''].join(' ')}
          onClick={() => setTab('installations')}
        >
          我的安装（{installations.length}）
        </button>
      </div>

      {loading ? (
        <Skeleton count={3} />
      ) : error !== undefined ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : tab === 'assets' ? (
        assets.length === 0 ? (
          <EmptyState
            title="还没有发布任何资源"
            description="创建第一个 Agent、Skill 或 MCP，提交审核后即可进入公开目录。"
            actionLabel="新建资源"
            onAction={() => navigate('/me/assets/new')}
          />
        ) : (
          <div className={page.list}>
            {assets.map((asset) => (
              <div className={page.listRow} key={asset.id}>
                <div className={page.rowMain}>
                  <div className={page.metaRow}>
                    <a
                      className={page.cardLink}
                      href={`/assets/${asset.id}`}
                      onClick={(event) => {
                        event.preventDefault()
                        navigate(`/assets/${asset.id}`)
                      }}
                    >
                      <strong>{asset.displayName}</strong>
                    </a>
                    <Badge tone="accent">{labelOf(KIND_LABELS, asset.kind)}</Badge>
                    <Badge tone={assetStatusTone(asset.status)}>
                      {labelOf(ASSET_STATUS_LABELS, asset.status)}
                    </Badge>
                    <span className={page.mono}>v{asset.version}</span>
                  </div>
                  <span className={page.muted}>
                    {asset.name} · 更新于 {formatDateTime(asset.updatedAt)}
                  </span>
                  {asset.reviewNote !== null && asset.reviewNote !== '' && (
                    <span className={page.muted}>审核意见：{asset.reviewNote}</span>
                  )}
                </div>
                <div className={page.rowActions}>
                  {(asset.status === 'draft' || asset.status === 'rejected') && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/me/assets/${asset.id}/edit`)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        编辑
                      </Button>
                      <Button
                        size="sm"
                        loading={busy}
                        onClick={() =>
                          void act(() => submitAsset(asset.id), '已提交审核，等待管理员处理')
                        }
                      >
                        <Send size={15} aria-hidden="true" />
                        提交审核
                      </Button>
                    </>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/assets/${asset.id}`)}>
                    详情
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : installations.length === 0 ? (
        <EmptyState
          title="尚未安装任何 Hub 资源"
          description="前往资源目录浏览已发布资产，一键安装到个人 Hola 资产。"
          actionLabel="浏览资源目录"
          onAction={() => navigate('/')}
        />
      ) : (
        <div className={page.list}>
          {installations.map((item) => (
            <div className={page.listRow} key={item.id}>
              <div className={page.rowMain}>
                <div className={page.metaRow}>
                  <a
                    className={page.cardLink}
                    href={`/assets/${item.assetId}`}
                    onClick={(event) => {
                      event.preventDefault()
                      navigate(`/assets/${item.assetId}`)
                    }}
                  >
                    <strong>{item.displayName ?? item.assetName ?? item.assetId}</strong>
                  </a>
                  <Badge tone={item.updateAvailable ? 'warn' : 'success'}>
                    {item.updateAvailable
                      ? `可更新至 v${item.latestVersion ?? ''}`
                      : `v${item.installedVersion}`}
                  </Badge>
                </div>
                <span className={page.muted}>
                  已安装 v{item.installedVersion} · 同步于 {formatDateTime(item.syncedAt)}
                </span>
              </div>
              <div className={page.rowActions}>
                {item.updateAvailable && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setStrategy('keep_local')
                      setUpdateItem(item)
                    }}
                  >
                    <ArrowUpRight size={15} aria-hidden="true" />
                    更新
                  </Button>
                )}
                <Button variant="danger" size="sm" onClick={() => setUninstallId(item.id)}>
                  <Trash2 size={15} aria-hidden="true" />
                  卸载
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={uninstallId !== undefined}
        title="确认卸载该资源？"
        danger
        confirmLabel="确认卸载"
        loading={busy}
        onClose={() => setUninstallId(undefined)}
        onConfirm={() => {
          const target = uninstallId
          setUninstallId(undefined)
          if (target !== undefined) {
            void act(() => uninstallInstallation(target), '已卸载个人安装')
          }
        }}
      >
        仅移除个人资产关联与本地物化内容，不会删除 Hub 目录条目。
      </ConfirmDialog>

      <ConfirmDialog
        open={updateItem !== undefined}
        title="选择版本更新策略"
        confirmLabel="开始更新"
        loading={busy}
        onClose={() => setUpdateItem(undefined)}
        onConfirm={() => {
          const target = updateItem
          setUpdateItem(undefined)
          if (target !== undefined) {
            void act(
              () => updateInstallation(target.id, { strategy }),
              `已更新「${target.displayName ?? target.assetName ?? ''}」`,
            )
          }
        }}
      >
        <div className={styles.strategy}>
          <p className={page.muted}>
            将「{updateItem?.displayName ?? updateItem?.assetName ?? ''}」从 v
            {updateItem?.installedVersion} 更新至 v{updateItem?.latestVersion}。
          </p>
          <label className={styles.radioRow}>
            <input
              type="radio"
              name="update-strategy"
              checked={strategy === 'keep_local'}
              onChange={() => setStrategy('keep_local')}
            />
            <span>保留本地配置（默认）：沿用您当前的个人配置与密钥</span>
          </label>
          <label className={styles.radioRow}>
            <input
              type="radio"
              name="update-strategy"
              checked={strategy === 'overwrite'}
              onChange={() => setStrategy('overwrite')}
            />
            <span>使用 Hub 新版覆盖：以新版本 manifest 替换本地配置</span>
          </label>
        </div>
      </ConfirmDialog>
    </div>
  )
}
