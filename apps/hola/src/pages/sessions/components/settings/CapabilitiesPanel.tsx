/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Badge } from '@/widgets/ui/badge'
import { Card, CardContent } from '@/widgets/ui/card'
import { SLASH_COMMANDS } from '../../lib/slash-commands'
import styles from './ProgramsPanel.module.css'

/** 对话能力设置：展示并说明已接入的 DSH 原生命令与子代理事件能力。 */
export function CapabilitiesPanel(): ReactElement {
  return (
    <div className={`wgt-CapabilitiesPanel ${styles.panel}`}>
      <p className={styles.hint}>
        Hola 对话输入区支持 DSH 原生斜杠命令；命令与子代理事件会在对话流中显示对应语义卡片。
      </p>
      <div className={styles.stack}>
        {SLASH_COMMANDS.map((command) => (
          <Card key={command.id} className={styles.card}>
            <CardContent className={styles.body}>
              <div className={styles.text}>
                <div className={styles.name}>
                  /{command.name}
                  {command.aliases.length > 0 && `（/${command.aliases.join(' / /')}）`}
                </div>
                <div className={styles.description}>{command.description}</div>
              </div>
              <Badge variant="secondary">可用</Badge>
            </CardContent>
          </Card>
        ))}
        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.text}>
              <div className={styles.name}>子代理生命周期</div>
              <div className={styles.description}>
                订阅 DSH subagent.started / subagent.finished
                顶层通知，在对话内展示运行中与完成状态。
              </div>
            </div>
            <Badge variant="secondary">已接入</Badge>
          </CardContent>
        </Card>
        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.text}>
              <div className={styles.name}>工具审批</div>
              <div className={styles.description}>
                当前无交互式审批面板，需要审批的工具调用会按 fail-closed
                策略自动拒绝并显示审批卡片。
              </div>
            </div>
            <Badge variant="outline">自动拒绝</Badge>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
