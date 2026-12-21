/**
 * @name ExtensionsPanel.tsx
 * @description 扩展入口：跳转到独立的资产管理抽屉。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Blocks } from 'lucide-react'
import type { ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import styles from '@pages/sessions/components/settings/ExtensionsPanel.module.css'

/** 扩展入口：跳转到独立的资产管理抽屉。 */
export function ExtensionsPanel(props: { onOpenAssets(): void }): ReactElement {
  return (
    <div className={`wgt-ExtensionsPanel ${styles.panel}`}>
      <p className={styles.hint}>
        管理 Agents（角色）、Skills（技能）、MCP
        服务和插件市场。扩展会在新会话或下一次模型调用时生效。
      </p>
      <Card className={styles.card}>
        <CardContent className={styles.body}>
          <div className={styles.iconBox}>
            <Blocks />
          </div>
          <div className={styles.text}>
            <div className={styles.name}>资产管理</div>
            <div className={styles.description}>
              安装、启停与配置 Agents / Skills / MCPs / Plugin
            </div>
          </div>
          <Button onClick={props.onOpenAssets}>打开</Button>
        </CardContent>
      </Card>
    </div>
  )
}
