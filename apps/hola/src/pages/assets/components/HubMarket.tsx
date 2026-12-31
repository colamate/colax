/**
 * @name HubMarket.tsx
 * @description Hola 扩展管理中的 Hub 页签：官方验证目录、一键安装、版本更新与个人资产发布。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ExternalLink, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Input } from '@widget/ui/input'
import { api } from '@widget/api/api'
import type { HubAssetItem, HubAssetKind, HubInstallationItem } from '@widget/api/interface/hub'
import { describe } from '@widget/lib/describe-error'
import styles from '@pages/assets/components/HubMarket.module.css'

const KIND_LABELS: Record<HubAssetKind, string> = {
  agent: 'Agent',
  skill: 'Skill',
  mcp: 'MCP',
  template: 'Template',
}

const LEVEL_LABELS: Record<string, string> = {
  official: '官方认证',
  verified: '社区已验证',
  experimental: '实验',
}

/** Hub 页签：浏览官方验证资产、安装到个人资产库并查看可更新版本。 */
export function HubMarket(): ReactElement {
  const [assets, setAssets] = useState<HubAssetItem[]>([])
  const [installations, setInstallations] = useState<HubInstallationItem[]>([])
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<HubAssetKind | 'all'>('all')
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [publishName, setPublishName] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [catalog, installed] = await Promise.all([
        api.listAssets({
          ...(kind === 'all' ? {} : { kind }),
          ...(query.trim() === '' ? {} : { q: query.trim() }),
          sort: 'installs',
        }),
        api.listInstallations(),
      ])
      setAssets(catalog.items)
      setInstallations(installed.items)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [kind, query])

  useEffect(() => {
    void load()
  }, [load])

  const install = async (asset: HubAssetItem): Promise<void> => {
    setBusyId(asset.id)
    try {
      await api.installAsset(asset.id, { strategy: 'keep_local' })
      toast.success(`已安装 ${asset.displayName} 到个人资产`)
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  const update = async (installation: HubInstallationItem): Promise<void> => {
    setBusyId(installation.id)
    try {
      await api.updateInstallation(installation.id, 'keep_local')
      toast.success('已更新安装版本（保留本地配置）')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  const uninstall = async (installation: HubInstallationItem): Promise<void> => {
    setBusyId(installation.id)
    try {
      await api.uninstallInstallation(installation.id)
      toast.success('已卸载')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  const publish = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const name = publishName.trim()
    if (name === '') return
    setBusyId('publish')
    try {
      const created = await api.publishAsset({
        kind: 'skill',
        name,
        displayName: name,
        description: '从 Hola 个人资产发布到 Hub',
        manifest: {
          name,
          description: '从 Hola 个人资产发布到 Hub',
          content: `---\nname: ${name}\ndescription: 从 Hola 个人资产发布到 Hub\n---\n\n`,
        },
      })
      await api.submitAsset(created.asset.id)
      setPublishName('')
      toast.success('已提交 Hub 审核')
      await load()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  const installedByAsset = new Map(installations.map((item) => [item.assetId, item]))

  return (
    <div className={styles.hub}>
      <div className={styles.intro}>
        <div>
          <p className={styles.heading}>官方验证 Hub 应用</p>
          <p className={styles.hint}>
            仅展示已通过审核的 Agents / Skills / MCPs /
            Templates；安装后进入个人资产库并按需同步到运行时。
          </p>
        </div>
        <div className={styles.links}>
          <a href="https://hub.colamuse.com" target="_blank" rel="noreferrer">
            <ExternalLink />
            打开 Hub
          </a>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
            data-testid="hub-refresh"
          >
            <RefreshCw />
            刷新
          </Button>
        </div>
      </div>

      <form
        className={styles.filters}
        onSubmit={(event) => {
          event.preventDefault()
          void load()
        }}
      >
        <div className={styles.search}>
          <Search />
          <Input
            aria-label="搜索 Hub 资产"
            placeholder="搜索名称或描述"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className={styles.chips} role="group" aria-label="按资产类型筛选">
          {(['all', 'agent', 'skill', 'mcp', 'template'] as const).map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              variant={kind === item ? 'default' : 'outline'}
              onClick={() => setKind(item)}
            >
              {item === 'all' ? '全部' : KIND_LABELS[item]}
            </Button>
          ))}
        </div>
      </form>

      {error !== null && (
        <Alert variant="destructive" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {installations.length > 0 && (
        <section className={styles.section} aria-label="我的 Hub 安装">
          <h3 className={styles.sectionTitle}>我的安装</h3>
          <div className={styles.list}>
            {installations.map((item) => (
              <div key={item.id} className={styles.row} data-testid={`hub-installation-${item.id}`}>
                <div>
                  <span className={styles.rowName}>{item.displayName ?? item.assetName}</span>
                  <span className={styles.rowMeta}>
                    v{item.installedVersion}
                    {item.updateAvailable ? ` · 可升级至 v${item.latestVersion}` : ''}
                  </span>
                </div>
                <div className={styles.rowActions}>
                  {item.updateAvailable && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId !== null}
                      onClick={() => void update(item)}
                    >
                      更新
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId !== null}
                    onClick={() => void uninstall(item)}
                  >
                    卸载
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={styles.section} aria-label="Hub 目录">
        <h3 className={styles.sectionTitle}>目录（{assets.length}）</h3>
        {loading && assets.length === 0 ? (
          <p className={styles.hint} data-motion-essential>
            正在加载 Hub 目录…
          </p>
        ) : assets.length === 0 ? (
          <div className={styles.empty}>
            <p>暂无匹配的 Hub 资产</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setQuery('')
                setKind('all')
              }}
            >
              清除筛选
            </Button>
          </div>
        ) : (
          <div className={styles.grid}>
            {assets.map((asset) => {
              const installed = installedByAsset.get(asset.id)
              return (
                <Card key={asset.id} data-testid={`hub-asset-${asset.id}`}>
                  <CardContent className={styles.card}>
                    <div className={styles.cardHead}>
                      <span className={styles.cardName}>{asset.displayName}</span>
                      <Badge variant="secondary">{KIND_LABELS[asset.kind]}</Badge>
                      <Badge
                        variant={asset.verificationLevel === 'official' ? 'default' : 'secondary'}
                      >
                        {LEVEL_LABELS[asset.verificationLevel] ?? asset.verificationLevel}
                      </Badge>
                    </div>
                    <p className={styles.description}>{asset.description || '暂无描述'}</p>
                    <div className={styles.rowMeta}>
                      v{asset.version} · {asset.surface} · {asset.installCount} 次安装
                    </div>
                    <div className={styles.cardActions}>
                      {installed === undefined ? (
                        <Button
                          size="sm"
                          disabled={busyId !== null}
                          data-testid={`hub-install-${asset.id}`}
                          onClick={() => void install(asset)}
                        >
                          安装到 Hola
                        </Button>
                      ) : (
                        <Badge variant="secondary">已安装 v{installed.installedVersion}</Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <form className={styles.publish} onSubmit={(event) => void publish(event)}>
        <div>
          <p className={styles.sectionTitle}>发布到 Hub</p>
          <p className={styles.hint}>提交后进入官方审核队列，通过后才对全部用户可见。</p>
        </div>
        <div className={styles.publishRow}>
          <Input
            aria-label="发布资产名称"
            placeholder="小写字母、数字与连字符，如 code-review-skill"
            value={publishName}
            onChange={(event) => setPublishName(event.target.value)}
          />
          <Button type="submit" size="sm" disabled={busyId !== null || publishName.trim() === ''}>
            提交审核
          </Button>
        </div>
      </form>
    </div>
  )
}
