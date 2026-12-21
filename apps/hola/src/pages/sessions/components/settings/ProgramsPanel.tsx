/**
 * @name ProgramsPanel.tsx
 * @description 程序：第三方服务接入的规划入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Card, CardContent } from '@widget/ui/card'
import styles from '@pages/sessions/components/settings/ProgramsPanel.module.css'

const PROGRAMS = [
  { name: 'Gmail', description: '读取邮件、生成回复草稿' },
  { name: '百度搜索', description: '在对话中检索实时网页信息' },
  { name: '百度网盘', description: '挂载文件与目录作为会话资源' },
]

/** 程序：第三方服务接入的规划入口。 */
export function ProgramsPanel(): ReactElement {
  return (
    <div className={`wgt-ProgramsPanel ${styles.panel}`}>
      <p className={styles.hint}>
        程序会把第三方服务接入 Hola 的对话能力。以下入口为下一阶段规划，当前版本暂未开放。
      </p>
      <div className={styles.stack}>
        {PROGRAMS.map((item) => (
          <Card key={item.name} className={styles.card}>
            <CardContent className={styles.body}>
              <div className={styles.text}>
                <div className={styles.name}>{item.name}</div>
                <div className={styles.description}>{item.description}</div>
              </div>
              <Badge variant="outline">敬请期待</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
