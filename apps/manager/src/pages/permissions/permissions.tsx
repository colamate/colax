/**
 * @name permissions.tsx
 * @description 权限管理页：角色与管理员账号两个页签。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Card, CardContent } from '@widget/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@widget/ui/tabs'
import { ManagersPanel } from '@pages/permissions/components/ManagersPanel'
import { RolesPanel } from '@pages/permissions/components/RolesPanel'
import styles from '@pages/permissions/permissions.module.css'

/**
 * 权限管理页：角色与管理员账号两个页签。
 *
 * @param props.token 管理端 access token
 * @returns 权限管理页
 */
export function Permissions(props: { token: string }): ReactElement {
  return (
    <Card>
      <CardContent className={styles.body}>
        <Tabs defaultValue="roles">
          <TabsList>
            <TabsTrigger value="roles">角色与权限</TabsTrigger>
            <TabsTrigger value="managers">管理员账号</TabsTrigger>
          </TabsList>
          <TabsContent value="roles">
            <RolesPanel token={props.token} />
          </TabsContent>
          <TabsContent value="managers">
            <ManagersPanel token={props.token} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
