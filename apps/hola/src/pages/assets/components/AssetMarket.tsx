/**
 * @name AssetMarket.tsx
 * @description 资产市场：skills.sh 与 Official MCP Registry 搜索与一键导入。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Search } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactElement } from 'react'
import { toast } from 'sonner'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Input } from '@widget/ui/input'
import { api } from '@widget/api/api'
import type {
  AssetCapabilities,
  AssetImportSource,
  MarketMcpItem,
  MarketSkillItem,
  McpImportSource,
  McpServerItem,
  SkillItem,
} from '@widget/api/interface/assets'
import { describe } from '@widget/lib/describe-error'
import { mcpStatusInfo } from '@pages/assets/lib/asset-status'
import { AssetImportDialog } from '@pages/assets/components/AssetImportDialog'
import styles from '@pages/assets/components/AssetMarket.module.css'

type MarketSource = 'skills' | 'mcp'

function skillMarketId(skill: SkillItem): string | null {
  const metadata = skill.manifest?.metadata
  if (typeof metadata !== 'object' || metadata === null) return null
  const marketId = (metadata as { marketId?: unknown }).marketId
  return typeof marketId === 'string' ? marketId : null
}

function formatInstalls(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(value)
}

/** 资产市场：skills.sh 与 Official MCP Registry 搜索与一键导入。 */
export function AssetMarket(props: {
  readonly skills: readonly SkillItem[]
  readonly mcps: readonly McpServerItem[]
  readonly capabilities: AssetCapabilities | null
  readonly onImported: () => Promise<void> | void
}): ReactElement {
  const [source, setSource] = useState<MarketSource>('skills')
  const [query, setQuery] = useState('')
  const [skillItems, setSkillItems] = useState<readonly MarketSkillItem[]>([])
  const [mcpItems, setMcpItems] = useState<readonly MarketMcpItem[]>([])
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [prefilled, setPrefilled] = useState<MarketMcpItem | null>(null)

  const installedSkillIds = useMemo(() => {
    const ids = new Set<string>()
    for (const skill of props.skills) {
      const id = skillMarketId(skill)
      if (id !== null) ids.add(id)
    }
    return ids
  }, [props.skills])

  const installedMcpServers = useMemo(() => {
    const map = new Map<string, McpServerItem>()
    for (const server of props.mcps) {
      if (server.serverName !== null) map.set(server.serverName, server)
    }
    return map
  }, [props.mcps])

  const switchSource = (next: MarketSource): void => {
    if (next === source) return
    setSource(next)
    setSkillItems([])
    setMcpItems([])
    setSearched(false)
    setError(null)
  }

  const setItems = (items: readonly (MarketSkillItem | MarketMcpItem)[]): void => {
    if (source === 'skills') setSkillItems(items as readonly MarketSkillItem[])
    else setMcpItems(items as readonly MarketMcpItem[])
  }

  const items = source === 'skills' ? skillItems : mcpItems

  const search = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setError(null)
    const trimmed = query.trim()
    if (source === 'skills' && trimmed.length < 2) {
      setError('请输入至少 2 个字符再搜索 skills.sh')
      return
    }
    setLoading(true)
    try {
      const result =
        source === 'skills'
          ? await api.searchMarketSkills(trimmed)
          : await api.searchMarketMcp(trimmed)
      setItems(result.items)
      setSearched(true)
    } catch (caught) {
      setError(describe(caught))
      setItems([])
      setSearched(true)
    } finally {
      setLoading(false)
    }
  }

  const importSkill = async (item: MarketSkillItem): Promise<void> => {
    if (importing !== null) return
    setImporting(item.id)
    try {
      const result = await api.importMarketSkill(item.id)
      toast.success(`已导入 ${result.skill.name}`)
      await props.onImported()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setImporting(null)
    }
  }

  const importMcp = async (item: MarketMcpItem): Promise<void> => {
    if (importing !== null || !item.installable || item.manifest === null) return
    if (item.requiresConfig) {
      setPrefilled(item)
      return
    }
    setImporting(item.id)
    try {
      const result = await api.importMcpServer({
        source: { kind: 'inline', manifest: item.manifest },
        enabled: true,
      })
      toast.success(
        `已导入 ${result.mcpServer.name}（${mcpStatusInfo(result.mcpServer.status).label}）`,
      )
      await props.onImported()
    } catch (caught) {
      toast.error(describe(caught))
    } finally {
      setImporting(null)
    }
  }

  const submitPrefilled = async (input: {
    source: AssetImportSource
    enabled: boolean
  }): Promise<void> => {
    if (prefilled === null) return
    try {
      const result = await api.importMcpServer({
        source: input.source as McpImportSource,
        enabled: input.enabled,
      })
      toast.success(
        `已导入 ${result.mcpServer.name}（${mcpStatusInfo(result.mcpServer.status).label}）`,
      )
      setPrefilled(null)
      await props.onImported()
    } catch (caught) {
      throw new Error(describe(caught), { cause: caught })
    }
  }

  return (
    <div className={`wgt-AssetMarket ${styles.market}`} data-testid="asset-market">
      <div className={styles.sourceRow}>
        <Button
          size="sm"
          variant={source === 'skills' ? 'default' : 'outline'}
          aria-pressed={source === 'skills'}
          data-testid="asset-market-source-skills"
          onClick={() => switchSource('skills')}
        >
          Skills 市场 · skills.sh
        </Button>
        <Button
          size="sm"
          variant={source === 'mcp' ? 'default' : 'outline'}
          aria-pressed={source === 'mcp'}
          data-testid="asset-market-source-mcp"
          onClick={() => switchSource('mcp')}
        >
          MCP 市场 · Official MCP Registry
        </Button>
      </div>
      <p className={styles.hint}>
        {source === 'skills'
          ? '搜索 skills.sh 公开目录，一键读取源码仓库的 SKILL.md 与附属文件并完成运行端同步。'
          : '搜索 Official MCP Registry；远程 Streamable HTTP 服务可直接导入，需要密钥的条目会打开预填确认弹窗。'}
        {source === 'mcp' && props.capabilities?.surface === 'cloud'
          ? ' 当前为云端模式：仅支持远程 Streamable HTTP MCP，stdio 包请在桌面本地模式导入。'
          : ''}
      </p>
      <form className={styles.searchForm} onSubmit={(event) => void search(event)}>
        <div className={styles.searchWrap}>
          <Search className={styles.searchIcon} aria-hidden />
          <Input
            aria-label={source === 'skills' ? '搜索 Skills 市场' : '搜索 MCP 市场'}
            data-testid="asset-market-search-input"
            className={styles.search}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setError(null)
            }}
            placeholder={
              source === 'skills'
                ? '输入关键字，例如 pdf、react、testing（至少 2 个字符）'
                : '输入服务名或关键字；留空查看最新注册的服务'
            }
            maxLength={100}
          />
        </div>
        <Button type="submit" size="sm" data-testid="asset-market-search-submit" disabled={loading}>
          {loading ? '搜索中…' : '搜索'}
        </Button>
      </form>
      {error !== null && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      {searched && !loading && items.length === 0 && error === null && (
        <div className={styles.empty} data-testid="asset-market-empty">
          没有找到匹配的{source === 'skills' ? ' Skills' : ' MCP 服务'}，换个关键字试试。
        </div>
      )}
      {items.length > 0 && (
        <div className={styles.grid}>
          {source === 'skills'
            ? skillItems.map((item) => {
                const installed = installedSkillIds.has(item.id)
                return (
                  <Card key={item.id} data-testid="asset-market-item">
                    <CardContent className={styles.cardBody}>
                      <div className={styles.head}>
                        <span className={styles.name}>{item.name}</span>
                        <Badge variant="secondary">{formatInstalls(item.installs)} 次安装</Badge>
                      </div>
                      <div className={styles.metaLine}>{item.source}</div>
                      <div className={styles.foot}>
                        <span className={styles.installs}>{item.skillId}</span>
                        <Button
                          size="sm"
                          variant={installed ? 'outline' : 'default'}
                          disabled={installed || importing !== null}
                          onClick={() => void importSkill(item)}
                        >
                          {installed ? '已安装' : importing === item.id ? '导入中…' : '一键导入'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            : mcpItems.map((item) => {
                const installedRow = installedMcpServers.get(item.serverName)
                const installed = installedRow !== undefined
                return (
                  <Card key={item.id} data-testid="asset-market-item">
                    <CardContent className={styles.cardBody}>
                      <div className={styles.head}>
                        <span className={styles.name}>{item.name}</span>
                        <Badge variant="secondary">v{item.version}</Badge>
                      </div>
                      <div className={styles.metaLine}>{item.id}</div>
                      {item.description !== '' && (
                        <p className={styles.description}>{item.description}</p>
                      )}
                      <div className={styles.badgeRow}>
                        {item.transports.length === 0 ? (
                          <Badge variant="outline">未知传输</Badge>
                        ) : (
                          item.transports.map((transport) => (
                            <Badge key={transport} variant="outline">
                              {transport}
                            </Badge>
                          ))
                        )}
                        {item.requiresConfig && <Badge variant="secondary">需填写配置</Badge>}
                        {installedRow !== undefined && (
                          <Badge variant={installedRow.enabled ? 'success' : 'outline'}>
                            {installedRow.enabled
                              ? mcpStatusInfo(installedRow.status).label
                              : '已停用'}
                          </Badge>
                        )}
                      </div>
                      {item.requiredConfigKeys.length > 0 && (
                        <div className={styles.configHints}>
                          需要配置：{item.requiredConfigKeys.join('、')}
                        </div>
                      )}
                      {!item.installable && item.unsupportedReason !== null && (
                        <div className={styles.unsupported}>{item.unsupportedReason}</div>
                      )}
                      <div className={styles.foot}>
                        <span className={styles.installs}>
                          {item.repositoryUrl !== null ? item.repositoryUrl : item.url}
                        </span>
                        <Button
                          size="sm"
                          variant={item.requiresConfig ? 'outline' : 'default'}
                          disabled={
                            installed ||
                            !item.installable ||
                            importing !== null ||
                            item.manifest === null
                          }
                          onClick={() => void importMcp(item)}
                        >
                          {installed
                            ? '已安装'
                            : importing === item.id
                              ? '导入中…'
                              : item.requiresConfig
                                ? '配置并导入'
                                : item.installable
                                  ? '一键导入'
                                  : '暂不支持'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
        </div>
      )}

      {prefilled !== null && (
        <AssetImportDialog
          kind="mcp"
          capabilities={props.capabilities}
          initialText={JSON.stringify(prefilled.manifest, null, 2)}
          onClose={() => setPrefilled(null)}
          onSubmit={submitPrefilled}
        />
      )}
    </div>
  )
}
