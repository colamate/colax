/**
 * @name PluginMarket.tsx
 * @description 插件市场：搜索、分类筛选、安装配置、启用开关、配置更新与卸载。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Search, Settings2, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { Input } from '@widget/ui/input'
import { Switch } from '@widget/ui/switch'
import type { SkillItem } from '@widget/api/interface/assets'
import type { MarketPlugin, PluginConfigValue } from '@pages/assets/interface/types'
import {
  PLUGIN_CATALOG,
  filterMarketPlugins,
  pluginCategories,
  pluginPermissionLabel,
} from '@pages/assets/lib/plugin-catalog'
import { PluginConfigDialog } from '@pages/assets/components/PluginConfigDialog'
import styles from '@pages/assets/components/PluginMarket.module.css'

interface PluginMarketProps {
  readonly skills: readonly SkillItem[]
  readonly onInstall: (
    plugin: MarketPlugin,
    values: Record<string, PluginConfigValue>,
  ) => Promise<void>
  readonly onConfigure: (
    skill: SkillItem,
    plugin: MarketPlugin,
    values: Record<string, PluginConfigValue>,
  ) => Promise<void>
  readonly onToggle: (skill: SkillItem, enabled: boolean) => Promise<void>
  readonly onUninstall: (plugin: MarketPlugin, skill: SkillItem) => Promise<void>
}

interface DialogTarget {
  readonly plugin: MarketPlugin
  readonly skill?: SkillItem
}

/**
 * 插件市场：搜索、分类筛选、安装配置、启用开关、配置更新与卸载。
 * 已安装状态完全从 registry 技能推导，刷新后配置保持一致。
 */
export function PluginMarket(props: PluginMarketProps): ReactElement {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [target, setTarget] = useState<DialogTarget | null>(null)
  const [pendingUninstall, setPendingUninstall] = useState<{
    plugin: MarketPlugin
    skill: SkillItem
  } | null>(null)

  const installedByPlugin = useMemo(() => {
    const map = new Map<string, SkillItem>()
    for (const skill of props.skills) {
      const metadata = skill.manifest?.metadata
      const pluginId =
        typeof metadata === 'object' && metadata !== null
          ? (metadata as { pluginId?: unknown }).pluginId
          : skill.config?.pluginId
      if (typeof pluginId === 'string') {
        map.set(pluginId, skill)
      }
    }
    return map
  }, [props.skills])

  const categories = useMemo(() => pluginCategories(PLUGIN_CATALOG), [])
  const filtered = useMemo(
    () => filterMarketPlugins(PLUGIN_CATALOG, query, category),
    [query, category],
  )
  const filtering = query.trim() !== '' || category !== '全部'

  const confirmUninstall = async (): Promise<void> => {
    if (pendingUninstall === null) return
    const { plugin, skill } = pendingUninstall
    try {
      await props.onUninstall(plugin, skill)
    } finally {
      setPendingUninstall(null)
    }
  }

  return (
    <div className={styles.market}>
      <div className={styles.controls}>
        <div className={styles.searchWrap}>
          <Search className={styles.searchIcon} aria-hidden />
          <Input
            aria-label="搜索插件"
            placeholder="搜索插件名称、说明或作者"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={styles.search}
          />
        </div>
        <div className={styles.categories} role="group" aria-label="插件分类">
          {categories.map((item) => (
            <Button
              key={item}
              size="sm"
              variant={item === category ? 'default' : 'outline'}
              aria-pressed={item === category}
              onClick={() => setCategory(item)}
            >
              {item}
            </Button>
          ))}
        </div>
      </div>

      {filtering && (
        <div className={styles.resultLine} role="status">
          筛选出 {filtered.length} / {PLUGIN_CATALOG.length} 个插件
        </div>
      )}

      {filtered.length === 0 ? (
        <div className={styles.empty}>没有匹配的插件，试试其他关键字或分类。</div>
      ) : (
        <div className={styles.grid}>
          {filtered.map((plugin) => {
            const installed = installedByPlugin.get(plugin.id)
            return (
              <Card key={plugin.id} data-testid={`plugin-card-${plugin.id}`}>
                <CardContent className={styles.cardBody}>
                  <div className={styles.head}>
                    <div className={styles.titleWrap}>
                      <span className={styles.name}>{plugin.name}</span>
                      <span className={styles.version}>v{plugin.version}</span>
                    </div>
                    <Badge variant="secondary">{plugin.category}</Badge>
                  </div>
                  <p className={styles.description}>{plugin.description}</p>
                  <div className={styles.metaRow}>
                    <span className={styles.author}>{plugin.author}</span>
                    <div className={styles.permissions} aria-label="权限">
                      {plugin.permissions.map((permission) => (
                        <Badge key={permission} variant="outline" className={styles.permission}>
                          {pluginPermissionLabel(permission)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className={styles.foot}>
                    <div className={styles.state}>
                      <Badge
                        variant={
                          installed === undefined
                            ? 'outline'
                            : !installed.enabled
                              ? 'outline'
                              : installed.status === 'failed'
                                ? 'destructive'
                                : installed.status === 'installed'
                                  ? 'success'
                                  : 'secondary'
                        }
                      >
                        {installed === undefined
                          ? '未安装'
                          : !installed.enabled
                            ? '已停用'
                            : installed.status === 'failed'
                              ? '安装失败'
                              : installed.status === 'installing' ||
                                  installed.status === 'verifying'
                                ? '安装中'
                                : '已安装'}
                      </Badge>
                      {installed !== undefined && (
                        <Switch
                          checked={installed.enabled}
                          aria-label={`启用 ${plugin.name}`}
                          onCheckedChange={(checked) => void props.onToggle(installed, checked)}
                        />
                      )}
                    </div>
                    {installed === undefined ? (
                      <Button size="sm" onClick={() => setTarget({ plugin })}>
                        安装
                      </Button>
                    ) : (
                      <div className={styles.actions}>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setTarget({ plugin, skill: installed })}
                        >
                          <Settings2 />
                          配置
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className={styles.dangerAction}
                          aria-label={`卸载 ${plugin.name}`}
                          onClick={() => setPendingUninstall({ plugin, skill: installed })}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {target !== null && (
        <PluginConfigDialog
          key={`${target.plugin.id}-${target.skill?.id ?? 'install'}`}
          plugin={target.plugin}
          skill={target.skill}
          onClose={() => setTarget(null)}
          onSubmit={async (values) => {
            if (target.skill === undefined) await props.onInstall(target.plugin, values)
            else await props.onConfigure(target.skill, target.plugin, values)
            setTarget(null)
          }}
        />
      )}

      <ConfirmDialog
        open={pendingUninstall !== null}
        title={`卸载 ${pendingUninstall?.plugin.name ?? '插件'}？`}
        description="卸载后可以随时从市场重新安装。"
        confirmText="卸载"
        onOpenChange={(open) => {
          if (!open) setPendingUninstall(null)
        }}
        onConfirm={() => void confirmUninstall()}
      />
    </div>
  )
}
