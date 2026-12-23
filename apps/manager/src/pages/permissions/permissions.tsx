/**
 * @name permissions.tsx
 * @description 权限管理页：角色与权限、管理员账号、审计日志三个页签（页签同步 URL）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Card, CardContent } from '@widget/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@widget/ui/tabs'
import { PERMISSIONS_TABS, type PermissionsTab } from '@common/config/routes'
import { Audit } from '@pages/audit/audit'
import { ManagersPanel } from '@pages/permissions/components/ManagersPanel'
import { RolesPanel } from '@pages/permissions/components/RolesPanel'
import styles from '@pages/permissions/permissions.module.css'

/**
 * 权限管理页：角色与权限、管理员账号、审计日志三个页签。
 *
 * @param props.token 管理端 access token
 * @param props.tab 当前页签（来自 URL ?tab=）
 * @param props.onTabChange 页签切换回调（写入 URL）
 * @returns 权限管理页
 */
export function Permissions(props: {
  token: string
  tab: PermissionsTab
  onTabChange: (tab: PermissionsTab) => void
}): ReactElement {
  return (
    <Card>
      <CardContent className={styles.body}>
        <Tabs
          value={props.tab}
          onValueChange={(value) => props.onTabChange(value as PermissionsTab)}
        >
          <TabsList>
            {PERMISSIONS_TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                data-testid={`permissions-tab-${tab.value}`}
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="roles">
            <RolesPanel token={props.token} />
          </TabsContent>
          <TabsContent value="managers">
            <ManagersPanel token={props.token} />
          </TabsContent>
          <TabsContent value="audit">
            <Audit token={props.token} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
