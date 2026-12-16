/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'
import type { LucideIcon } from 'lucide-react'

import styles from './LeftSider.module.css'

/** 全局面板区的一个导航入口：图标以组件形式传入，由本组件实例化。 */
export interface AssetNavItem {
  id: string
  icon: LucideIcon
  label: string
  meta?: string
  onOpen: () => void
}

/** 全局面板导航属性：入口数组驱动，对应上游 `sidebar.panellist`。 */
export interface AssetNavProps {
  items: readonly AssetNavItem[]
}

/**
 * 全局面板入口列表：对齐上游的纯行列表几何，不在行上方重复区标题。
 * 加新入口只需往 `items` 追加，无需改外壳。
 */
export function AssetNav(props: AssetNavProps): ReactElement {
  return (
    <nav className={`wgt-AssetNav ${styles.assets}`} aria-label="全局面板">
      {props.items.map((item) => (
        <button key={item.id} type="button" className={styles.navRow} onClick={item.onOpen}>
          <item.icon />
          {item.label}
        </button>
      ))}
    </nav>
  )
}
