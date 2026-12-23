/**
 * @name holaNav.tsx
 * @description Hola 二级/三级菜单：分组可折叠，按分组展示会话、运营商与用户管理入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ChevronDown, MessagesSquare, RadioTower, Users, type LucideIcon } from 'lucide-react'
import { useState, type ReactElement } from 'react'

import {
  HOLA_MENU,
  HOLA_NAV_STORAGE_KEY,
  parseCollapsedHolaGroups,
  toggleCollapsedHolaGroup,
  type HolaNavGroup,
  type HolaNavGroupKey,
  type HolaPage,
} from '@common/config/navigation'
import { cx } from '@widget/lib/cx'
import styles from '@widget/module/nav/holaNav.module.css'

const GROUP_ICONS: Record<HolaNavGroup['key'], LucideIcon> = {
  sessions: MessagesSquare,
  operators: RadioTower,
  users: Users,
}

function readCollapsed(): HolaNavGroupKey[] {
  try {
    return parseCollapsedHolaGroups(window.localStorage.getItem(HOLA_NAV_STORAGE_KEY))
  } catch {
    return []
  }
}

function persistCollapsed(next: readonly HolaNavGroupKey[]): void {
  try {
    window.localStorage.setItem(HOLA_NAV_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 本地存储不可用时只保留当前会话内折叠状态。
  }
}

/** Hola 二级/三级菜单：分组可折叠，按分组展示会话、运营商与用户管理入口。 */
export function HolaNav(props: {
  active: HolaPage
  onSelect: (page: HolaPage) => void
  mobile?: boolean
}): ReactElement {
  const [collapsed, setCollapsed] = useState<HolaNavGroupKey[]>(readCollapsed)

  const toggleGroup = (key: HolaNavGroupKey): void => {
    setCollapsed((current) => {
      const next = toggleCollapsedHolaGroup(current, key)
      persistCollapsed(next)
      return next
    })
  }

  return (
    <nav
      className={cx('wgt-HolaNav', styles.nav, props.mobile === true && styles.mobile)}
      aria-label="Hola 菜单"
    >
      {HOLA_MENU.map((group) => {
        const Icon = GROUP_ICONS[group.key]
        const isCollapsed = collapsed.includes(group.key)
        return (
          <section
            key={group.key}
            className={styles.group}
            data-testid={`hola-group-${group.key}`}
            data-collapsed={isCollapsed ? 'true' : 'false'}
          >
            <button
              type="button"
              className={styles.groupToggle}
              aria-expanded={!isCollapsed}
              aria-controls={`hola-group-panel-${group.key}`}
              data-testid={`hola-group-toggle-${group.key}`}
              onClick={() => toggleGroup(group.key)}
            >
              <Icon className={styles.groupIcon} />
              <span>{group.label}</span>
              <ChevronDown className={cx(styles.chevron, isCollapsed && styles.chevronCollapsed)} />
            </button>
            {!isCollapsed && (
              <div
                id={`hola-group-panel-${group.key}`}
                className={styles.children}
                data-testid={`hola-group-children-${group.key}`}
              >
                {group.children.map((leaf) => (
                  <button
                    key={leaf.key}
                    type="button"
                    className={cx(styles.leaf, props.active === leaf.key && styles.leafActive)}
                    aria-current={props.active === leaf.key ? 'page' : undefined}
                    data-testid={`hola-nav-${leaf.key}`}
                    onClick={() => props.onSelect(leaf.key)}
                  >
                    {leaf.label}
                  </button>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </nav>
  )
}
