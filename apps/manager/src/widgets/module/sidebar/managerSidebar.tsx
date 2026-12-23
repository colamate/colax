/**
 * @name managerSidebar.tsx
 * @description Alpha Admin 左侧栏：二级/三级菜单、折叠开关与底部用户信息入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  ClipboardList,
  IdCard,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

import type { HolaPage, PrimaryKey } from '@common/config/navigation'
import { PERMISSIONS_TABS, type PermissionsTab } from '@common/config/routes'
import { cx } from '@widget/lib/cx'
import { HolaNav } from '@widget/module/nav/holaNav'
import styles from '@widget/module/sidebar/managerSidebar.module.css'

const PERMISSIONS_ICONS: Record<PermissionsTab, LucideIcon> = {
  roles: ShieldCheck,
  managers: UserRound,
  audit: ClipboardList,
}

/** Alpha Admin 左侧栏：二级/三级菜单、折叠开关与底部用户信息入口。 */
export function ManagerSidebar(props: {
  primary: PrimaryKey
  holaPage: HolaPage
  permissionsTab: PermissionsTab
  collapsed: boolean
  onToggleCollapsed: () => void
  onSelectHome: () => void
  onSelectHolaPage: (page: HolaPage) => void
  onSelectPermissionsTab: (tab: PermissionsTab) => void
  accountSlot: ReactNode
}): ReactElement {

  console.log('11111111', props)
  const heading =
    props.primary === 'home' ? '个人中心' : props.primary === 'permissions' ? '权限管理' : 'Hola'

  return (
    <aside
      className={cx('wgt-ManagerSidebar', styles.sidebar, props.collapsed && styles.collapsed)}
      aria-label="侧边导航"
      data-testid="manager-sidebar"
      data-collapsed={props.collapsed ? 'true' : 'false'}
    >
      <div className={styles.top}>
        {!props.collapsed && <span className={styles.heading}>{heading}</span>}
        <button
          type="button"
          className={styles.toggle}
          aria-label={props.collapsed ? '展开侧边栏' : '折叠侧边栏'}
          aria-expanded={!props.collapsed}
          data-testid="sidebar-toggle"
          onClick={props.onToggleCollapsed}
        >
          {props.collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>

      {!props.collapsed && (
        <div className={styles.navScroll}>
          {props.primary === 'home' && (
            <section className={styles.group} data-testid="sidebar-group-home">
              <div className={styles.groupTitle}>
                <IdCard className={styles.groupIcon} />
                <span>账户</span>
              </div>
              <div className={styles.children}>
                <button
                  type="button"
                  className={cx(styles.leaf, styles.leafActive)}
                  aria-current="page"
                  data-testid="sidebar-nav-home"
                  onClick={props.onSelectHome}
                >
                  账号信息
                </button>
              </div>
            </section>
          )}
          {props.primary === 'hola' && (
            <HolaNav active={props.holaPage} onSelect={props.onSelectHolaPage} />
          )}
          {props.primary === 'permissions' && (
            <section className={styles.group} data-testid="sidebar-group-permissions">
              <div className={styles.groupTitle}>
                <ShieldCheck className={styles.groupIcon} />
                <span>权限与审计</span>
              </div>
              <div className={styles.children}>
                {PERMISSIONS_TABS.map((tab) => {
                  const Icon = PERMISSIONS_ICONS[tab.value]
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      className={cx(
                        styles.leaf,
                        styles.leafWithIcon,
                        props.permissionsTab === tab.value && styles.leafActive,
                      )}
                      aria-current={props.permissionsTab === tab.value ? 'page' : undefined}
                      data-testid={`sidebar-nav-permissions-${tab.value}`}
                      onClick={() => props.onSelectPermissionsTab(tab.value)}
                    >
                      <Icon className={styles.leafIcon} />
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      )}

      <div className={cx(styles.footer, props.collapsed && styles.footerCollapsed)}>
        {props.accountSlot}
      </div>
    </aside>
  )
}
