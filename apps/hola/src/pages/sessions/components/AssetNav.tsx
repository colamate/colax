/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'
import type { LucideIcon } from 'lucide-react'

import styles from './LeftSider.module.css'

/** 数据资产区的一个导航入口：图标以组件形式传入，由本组件实例化。 */
export interface AssetNavItem {
  id: string
  icon: LucideIcon
  label: string
  meta?: string
  onOpen: () => void
}

/** 数据资产区属性：入口数组驱动，对应上游 `sidebar.panellist` 的导航行。 */
export interface AssetNavProps {
  items: readonly AssetNavItem[]
}

/**
 * 数据资产区：标题 + 导航行列表。
 * 加新入口只需往 `items` 追加，无需改外壳（Phase 2 起由注册表提供）。
 */
export function AssetNav(props: AssetNavProps): ReactElement {
  return (
    <div className={styles.assets}>
      <div className={styles.sectionTitle}>数据资产</div>
      {props.items.map((item) => (
        <button key={item.id} type="button" className={styles.navRow} onClick={item.onOpen}>
          <item.icon />
          {item.label}
          {item.meta !== undefined && <span className={styles.navMeta}>{item.meta}</span>}
        </button>
      ))}
    </div>
  )
}
