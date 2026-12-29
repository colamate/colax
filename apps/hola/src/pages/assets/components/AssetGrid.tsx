/**
 * @name AssetGrid.tsx
 * @description 资产卡片网格：状态徽标、元信息、启停与编辑/探测/重试/删除操作。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { RefreshCw, RotateCcw, ScanSearch, Pencil, Trash2 } from 'lucide-react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Switch } from '@widget/ui/switch'
import { cx } from '@widget/lib/cx'
import type { AssetBadgeTone } from '@pages/assets/lib/asset-status'
import styles from '@pages/assets/components/AssetGrid.module.css'

/** 资产卡片条目。 */
export interface AssetGridItem {
  readonly id: string
  readonly name: string
  readonly meta: string
  readonly description: string
  readonly enabled: boolean
  readonly statusLabel?: string
  readonly statusTone?: AssetBadgeTone
  readonly statusMessage?: string | null
  readonly metaExtra?: string
  readonly onProbe?: () => void
  readonly onRetry?: () => void
  readonly onSync?: () => void
}

/** 资产卡片网格：图标开关 + 编辑/删除，支持状态与探测/重试/同步动作。 */
export function AssetGrid(props: {
  items: readonly AssetGridItem[]
  emptyText: string
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onToggle: (id: string, enabled: boolean) => void
}): ReactElement {
  if (props.items.length === 0) {
    return <div className={styles.empty}>{props.emptyText}</div>
  }

  return (
    <div className={cx('wgt-AssetGrid', styles.grid)}>
      {props.items.map((item) => (
        <Card key={item.id} data-testid={`asset-card-${item.id}`}>
          <CardContent className={styles.cardBody}>
            <div className={styles.head}>
              <span className={styles.name}>{item.name}</span>
              {item.statusLabel !== undefined && (
                <Badge
                  variant={item.statusTone ?? 'secondary'}
                  className={styles.status}
                  data-testid="asset-status"
                >
                  {item.statusLabel}
                </Badge>
              )}
              <Badge variant="secondary" className={styles.meta}>
                {item.meta}
              </Badge>
            </div>
            {item.metaExtra !== undefined && item.metaExtra !== '' && (
              <div className={styles.metaLine}>{item.metaExtra}</div>
            )}
            <p className={styles.description}>
              {item.description === '' ? '无配置' : item.description}
            </p>
            {item.statusMessage !== undefined &&
              item.statusMessage !== null &&
              item.statusMessage !== '' && (
                <div className={styles.statusMessage} role="status">
                  {item.statusMessage}
                </div>
              )}
            <div className={styles.foot}>
              <Switch
                checked={item.enabled}
                onCheckedChange={(checked) => props.onToggle(item.id, checked)}
                aria-label="启用"
              />
              <div className={styles.actions}>
                {item.onProbe !== undefined && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className={styles.iconButton}
                    aria-label="探测"
                    title="探测"
                    onClick={item.onProbe}
                  >
                    <ScanSearch />
                  </Button>
                )}
                {item.onRetry !== undefined && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className={styles.iconButton}
                    aria-label="重试"
                    title="重试"
                    onClick={item.onRetry}
                  >
                    <RotateCcw />
                  </Button>
                )}
                {item.onSync !== undefined && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className={styles.iconButton}
                    aria-label="重新同步"
                    title="重新同步"
                    onClick={item.onSync}
                  >
                    <RefreshCw />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className={styles.iconButton}
                  aria-label="编辑"
                  onClick={() => props.onEdit(item.id)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cx(styles.iconButton, styles.danger)}
                  aria-label="删除"
                  onClick={() => props.onDelete(item.id)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
