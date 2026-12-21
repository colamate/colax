/**
 * @name CapabilitiesPanel.tsx
 * @description 对话能力设置：默认权限、DSH 命令、子代理、审批与 Host 能力面。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import type { SettingsSectionProps } from '@widget/plugins'
import {
  PERMISSION_PRESETS,
  permissionPresetLabel,
  type PermissionPresetId,
} from '@common/config/permissions'
import { useChatCommands } from '@pages/sessions/module/data/useChatCommands'
import { useHarnessCapabilities } from '@pages/sessions/module/data/useHarnessCapabilities'
import styles from '@pages/sessions/components/settings/ProgramsPanel.module.css'

const STATUS_LABELS: Record<string, string> = {
  supported: '可用',
  degraded: '降级',
  planned: '计划中',
}

/** 对话能力设置：默认权限、DSH 命令、子代理、审批与 Host 能力面。 */
export function CapabilitiesPanel(props: SettingsSectionProps): ReactElement {
  const commands = useChatCommands()
  const harness = useHarnessCapabilities()
  const [riskPending, setRiskPending] = useState<PermissionPresetId | null>(null)
  const applyDefaultPermission = (preset: PermissionPresetId): void => {
    props.onChange({ ...props.preferences, defaultPermission: preset })
    setRiskPending(null)
  }
  const requestDefaultPermission = (preset: PermissionPresetId): void => {
    const definition = PERMISSION_PRESETS.find((item) => item.id === preset)
    if (definition?.risk === true) {
      setRiskPending(preset)
      return
    }
    applyDefaultPermission(preset)
  }
  return (
    <div className={`wgt-CapabilitiesPanel ${styles.panel}`}>
      <p className={styles.hint}>
        Hola 对话输入区支持 DSH 原生斜杠命令；命令与子代理事件会在对话流中显示对应语义卡片。
      </p>
      <div className={styles.stack}>
        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.text}>
              <div className={styles.name}>新建会话默认权限</div>
              <div className={styles.description}>
                当前：{permissionPresetLabel(props.preferences.defaultPermission)}
                ；已有会话在输入区单独切换
              </div>
            </div>
            <div className={styles.actions}>
              {PERMISSION_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="sm"
                  variant={
                    props.preferences.defaultPermission === preset.id ? 'default' : 'outline'
                  }
                  data-testid={`default-permission-${preset.id}`}
                  onClick={() => requestDefaultPermission(preset.id)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
        {riskPending !== null && (
          <div className={styles.risk} role="alert" data-testid="permission-risk-confirm">
            <span>完全访问允许执行命令并访问工作区外资源，请确认仅在可信会话中使用。</span>
            <div className={styles.actions}>
              <Button size="sm" variant="outline" onClick={() => setRiskPending(null)}>
                取消
              </Button>
              <Button
                size="sm"
                data-testid="confirm-full-access"
                onClick={() => applyDefaultPermission(riskPending)}
              >
                确认启用
              </Button>
            </div>
          </div>
        )}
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
                需要审批的工具调用会在输入区弹出审批卡，支持允许/拒绝，超时或取消按 fail-closed
                自动拒绝。
              </div>
            </div>
            <Badge variant="secondary">交互审批</Badge>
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
