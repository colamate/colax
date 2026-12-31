/**
 * @name CatalogPage.tsx
 * @description Hub 资源目录页：按类型/分类/标签/关键词/排序筛选与一键安装。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { Download, Plus } from 'lucide-react'

import {
  ASSET_STATUS_LABELS,
  CATEGORY_LABELS,
  KIND_LABELS,
  SURFACE_LABELS,
  assetStatusTone,
  buildAssetQuery,
  defaultAssetFilters,
  formatCount,
  isInstallableOnCloud,
  labelOf,
  type AssetFilterState,
} from '@common/config/labels'
import {
  ApiError,
  installAsset,
  listAssets,
  type HubAsset,
  type ListResponse,
  type UserSession,
} from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { navigate, redirectToUserLogin } from '@widget/lib/router'
import { Badge } from '@widget/ui/Badge'
import { Button } from '@widget/ui/Button'
import { Notice } from '@widget/ui/Notice'
import page from '@widget/ui/Page.module.css'
import { EmptyState, ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import styles from './CatalogPage.module.css'

export interface CatalogPageProps {
  /** 当前用户登录态；决定安装与「我的发布」可用性。 */
  user?: UserSession
}

/**
 * 渲染公开资源目录与筛选栏；匿名可读，写操作引导登录。
 *
 * @param props 当前用户会话
 * @returns 目录页面
 */
export function CatalogPage({ user }: CatalogPageProps) {
  const [filters, setFilters] = useState<AssetFilterState>(defaultAssetFilters)
  const [result, setResult] = useState<ListResponse<HubAsset>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | undefined>()
  const [installingId, setInstallingId] = useState<string | undefined>()

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      setResult(await listAssets(buildAssetQuery(filters)))
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'UNAUTHORIZED') {
        redirectToUserLogin('/')
        return
      }
      setError(describeApiError(caught))
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => {
    void load()
  }, [load])

  const update = <K extends keyof AssetFilterState>(key: K, value: AssetFilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }))
  }

  const handleInstall = async (asset: HubAsset) => {
    if (user === undefined) {
      redirectToUserLogin(`/assets/${asset.id}`)
      return
    }
    setInstallingId(asset.id)
    setNotice(undefined)
    try {
      const response = await installAsset(asset.id, { strategy: 'keep_local' })
      setNotice({
        tone: 'success',
        text: response.created
          ? `已安装「${asset.displayName}」到 Hola（${response.installation.installedVersion}）`
          : `「${asset.displayName}」此前已安装，可直接前往 Hola 使用`,
      })
    } catch (caught) {
      setNotice({ tone: 'error', text: describeApiError(caught) })
    } finally {
      setInstallingId(undefined)
    }
  }

  const hasFilters =
    filters.kind !== '' ||
    filters.category !== '' ||
    filters.surface !== '' ||
    filters.q !== '' ||
    filters.tag !== '' ||
    filters.mine

  return (
    <div>
      <div className={page.pageHead}>
        <div className={page.titleRow}>
          <h1 className={page.title}>资源目录</h1>
          <p className={page.subtitle}>
            浏览经审核发布的 Agent、Skill 与 MCP，一键安装到个人 Hola 资产。
          </p>
        </div>
        <div className={page.headActions}>
          {user !== undefined && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/me/assets/new')}>
              <Plus size={16} aria-hidden="true" />
              发布资源
            </Button>
          )}
        </div>
      </div>

      {notice === undefined ? null : (
        <div className={styles.notice}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <form
        className={page.filterBar}
        aria-label="资源筛选"
        onSubmit={(event) => {
          event.preventDefault()
          void load()
        }}
      >
        <div className={`${page.filterItem} ${page.filterGrow}`}>
          <label htmlFor="catalog-q">关键词</label>
          <input
            id="catalog-q"
            type="search"
            placeholder="搜索名称或描述"
            value={filters.q}
            onChange={(event) => update('q', event.target.value)}
          />
        </div>
        <div className={page.filterItem}>
          <label htmlFor="catalog-kind">类型</label>
          <select
            id="catalog-kind"
            value={filters.kind}
            onChange={(event) => update('kind', event.target.value)}
          >
            <option value="">全部类型</option>
            {Object.entries(KIND_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={page.filterItem}>
          <label htmlFor="catalog-category">分类</label>
          <select
            id="catalog-category"
            value={filters.category}
            onChange={(event) => update('category', event.target.value)}
          >
            <option value="">全部分类</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={page.filterItem}>
          <label htmlFor="catalog-surface">运行端</label>
          <select
            id="catalog-surface"
            value={filters.surface}
            onChange={(event) => update('surface', event.target.value)}
          >
            <option value="">全部运行端</option>
            {Object.entries(SURFACE_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={page.filterItem}>
          <label htmlFor="catalog-tag">标签</label>
          <input
            id="catalog-tag"
            placeholder="单个标签"
            value={filters.tag}
            onChange={(event) => update('tag', event.target.value)}
          />
        </div>
        <div className={page.filterItem}>
          <label htmlFor="catalog-sort">排序</label>
          <select
            id="catalog-sort"
            value={filters.sort}
            onChange={(event) => update('sort', event.target.value)}
          >
            <option value="updated">最近更新</option>
            <option value="installs">安装量</option>
            <option value="name">名称</option>
          </select>
        </div>
        {user !== undefined && (
          <div className={page.filterItem}>
            <label htmlFor="catalog-mine">范围</label>
            <select
              id="catalog-mine"
              value={filters.mine ? '1' : '0'}
              onChange={(event) => update('mine', event.target.value === '1')}
            >
              <option value="0">公开目录</option>
              <option value="1">我的全部资产</option>
            </select>
          </div>
        )}
        <Button type="submit" variant="secondary" size="sm">
          查询
        </Button>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(defaultAssetFilters())}>
            清除筛选
          </Button>
        )}
      </form>

      {loading ? (
        <Skeleton count={6} />
      ) : error !== undefined ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : result.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? '没有匹配的资源' : '资源目录暂为空'}
          description={
            hasFilters
              ? '试试更换关键词或清除筛选条件。'
              : '成为第一个发布 Agent、Skill 或 MCP 的作者。'
          }
          actionLabel={hasFilters ? '清除筛选' : user === undefined ? undefined : '发布资源'}
          onAction={
            hasFilters
              ? () => setFilters(defaultAssetFilters())
              : user === undefined
                ? undefined
                : () => navigate('/me/assets/new')
          }
        />
      ) : (
        <>
          <div className={page.grid}>
            {result.items.map((asset) => {
              const canInstall = isInstallableOnCloud(asset.surface, asset.manifest)
              return (
                <article className={page.card} key={asset.id} data-testid="asset-card">
                  <div className={page.cardHead}>
                    <h2 className={page.cardTitle}>
                      <a
                        className={page.cardLink}
                        href={`/assets/${asset.id}`}
                        onClick={(event) => {
                          event.preventDefault()
                          navigate(`/assets/${asset.id}`)
                        }}
                      >
                        {asset.displayName}
                      </a>
                    </h2>
                    <Badge tone="accent">{labelOf(KIND_LABELS, asset.kind)}</Badge>
                  </div>
                  <p className={page.description}>{asset.description || '暂无描述'}</p>
                  <div className={page.chips}>
                    {asset.tags.map((tag) => (
                      <span className={page.chip} key={tag}>
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <div className={page.metaRow}>
                    <span className={page.mono}>v{asset.version}</span>
                    <span>{labelOf(SURFACE_LABELS, asset.surface)}</span>
                    <span>{labelOf(CATEGORY_LABELS, asset.category)}</span>
                    <span>{formatCount(asset.installCount)} 次安装</span>
                    {filters.mine && (
                      <Badge tone={assetStatusTone(asset.status)}>
                        {labelOf(ASSET_STATUS_LABELS, asset.status)}
                      </Badge>
                    )}
                  </div>
                  <div className={styles.actionRow}>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={asset.status !== 'published' || !canInstall}
                      loading={installingId === asset.id}
                      onClick={() => void handleInstall(asset)}
                    >
                      <Download size={15} aria-hidden="true" />
                      安装到 Hola
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/assets/${asset.id}`)}
                    >
                      查看详情
                    </Button>
                    {!canInstall && <span className={styles.installed}>当前端不支持安装</span>}
                  </div>
                </article>
              )
            })}
          </div>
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
        </>
      )}
    </div>
  )
}
