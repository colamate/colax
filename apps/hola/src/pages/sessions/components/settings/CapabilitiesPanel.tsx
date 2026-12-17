/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Badge } from '@/widgets/ui/badge'
import { Card, CardContent } from '@/widgets/ui/card'
import { useChatCommands } from '../../module/data/useChatCommands'
import { useHarnessCapabilities } from '../../module/data/useHarnessCapabilities'
import styles from './ProgramsPanel.module.css'

const STATUS_LABELS: Record<string, string> = {
  supported: '可用',
  degraded: '降级',
  planned: '计划中',
}

/** 对话能力设置：展示并说明已接入的 DSH 原生命令、子代理事件与 Host 能力面。 */
export function CapabilitiesPanel(): ReactElement {
  const commands = useChatCommands()
  const harness = useHarnessCapabilities()
  return (
    <div className={`wgt-CapabilitiesPanel ${styles.panel}`}>
      <p className={styles.hint}>
        Hola 对话输入区支持 DSH 原生斜杠命令；命令与子代理事件会在对话流中显示对应语义卡片。
      </p>
      <div className={styles.stack}>
        {commands.map((command) => (
          <Card key={command.id} className={styles.card}>
            <CardContent className={styles.body}>
              <div className={styles.text}>
                <div className={styles.name}>
                  /{command.name}
                  {command.aliases.length > 0 && `（/${command.aliases.join(' / /')}）`}
                </div>
                <div className={styles.description}>{command.description}</div>
              </div>
              <Badge variant="secondary">
                {command.kind === 'popupSelect' ? '交互选择' : 'Host 命令'}
              </Badge>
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
        <div className={styles.name}>Host 能力面</div>
        {harness.loading && <div className={styles.description}>正在读取 Host 能力声明…</div>}
        {harness.error !== null && (
          <div className={styles.description}>Host 能力面暂不可用：{harness.error}</div>
        )}
        {harness.capabilities.map((capability) => (
          <Card key={capability.seam} className={styles.card}>
            <CardContent className={styles.body}>
              <div className={styles.text}>
                <div className={styles.name}>{capability.seam}</div>
                <div className={styles.description}>
                  {capability.note}（{capability.via}）
                </div>
              </div>
              <Badge variant="secondary">
                {STATUS_LABELS[capability.status] ?? capability.status}
              </Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
