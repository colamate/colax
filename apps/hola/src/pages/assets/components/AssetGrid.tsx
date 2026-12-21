/**
 * @name AssetGrid.tsx
 * @description 资产卡片网格：图标开关 + 编辑/删除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Pencil, Trash2 } from 'lucide-react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Switch } from '@widget/ui/switch'
import { cx } from '@widget/lib/cx'
import styles from '@pages/assets/components/AssetGrid.module.css'

/** 资产卡片网格：图标开关 + 编辑/删除。 */
export function AssetGrid(props: {
  items: Array<{
    id: string
    name: string
    meta: string
    description: string
    enabled: boolean
  }>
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
        <Card key={item.id}>
          <CardContent className={styles.cardBody}>
            <div className={styles.head}>
              <span className={styles.name}>{item.name}</span>
              <Badge variant="secondary" className={styles.meta}>
                {item.meta}
              </Badge>
            </div>
            <p className={styles.description}>
              {item.description === '' ? '无配置' : item.description}
            </p>
            <div className={styles.foot}>
              <Switch
                checked={item.enabled}
                onCheckedChange={(checked) => props.onToggle(item.id, checked)}
                aria-label="启用"
              />
              <div className={styles.actions}>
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
