/**
 * @name GeneralPanel.tsx
 * @description 通用设置：连接状态与手动重试、首次使用引导、部署版本与配置文件说明。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { RefreshCw, Server } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import type { SettingsSectionProps } from '@widget/plugins'
import { api } from '@widget/api/api'
import { APP_VERSION } from '@common/config/app-meta'
import styles from '@pages/sessions/components/settings/ProgramsPanel.module.css'

const ONBOARDING_KEY = 'colax.hola.onboarding.v1'

type HealthState =
  | { status: 'loading' }
  | { status: 'online'; env: string; uptime: number }
  | { status: 'offline'; message: string }

function readOnboardingDone(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1'
  } catch {
    return false
  }
}

function writeOnboardingDone(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1')
  } catch {
    // 存储不可用时仅保留当前会话状态。
  }
}

/** 通用设置：连接状态与手动重试、首次使用引导、部署版本与配置文件说明。 */
export function GeneralPanel(_props: SettingsSectionProps): ReactElement {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' })
  const [onboardingDone, setOnboardingDone] = useState(readOnboardingDone)

  const probe = useCallback(async (): Promise<void> => {
    setHealth({ status: 'loading' })
    try {
      const result = await api.health()
      setHealth({ status: 'online', env: result.env, uptime: result.uptime })
    } catch {
      setHealth({ status: 'offline', message: '无法连接服务器，请检查服务是否已启动。' })
    }
  }, [])

  useEffect(() => {
    void probe()
  }, [probe])

  const completeOnboarding = (): void => {
    writeOnboardingDone()
    setOnboardingDone(true)
  }

  return (
    <div className={`wgt-GeneralPanel ${styles.panel}`} data-testid="general-settings">
      <p className={styles.hint}>管理应用连接、首次使用引导与部署信息。</p>
      <div className={styles.stack}>
        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.text}>
              <div className={styles.name}>服务器连接</div>
              <div className={styles.description} data-testid="general-health">
                {health.status === 'loading' && '正在检测连接…'}
                {health.status === 'online' && `连接正常 · ${health.env}`}
                {health.status === 'offline' && health.message}
              </div>
            </div>
            <Badge
              variant={
                health.status === 'online'
                  ? 'secondary'
                  : health.status === 'offline'
                    ? 'destructive'
                    : 'outline'
              }
            >
              {health.status === 'online'
                ? '在线'
                : health.status === 'offline'
                  ? '离线'
                  : '检测中'}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              data-testid="general-health-retry"
              onClick={() => void probe()}
            >
              <RefreshCw />
              重新检测
            </Button>
          </CardContent>
        </Card>

        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.text}>
              <div className={styles.name}>首次使用引导</div>
              <div className={styles.description}>
                {onboardingDone
                  ? '已完成首次使用引导，可随时在设置中调整外观、模型与扩展。'
                  : '步骤：登录账号 → 配置模型供应商 → 选择模型 → 开始对话，需要时在扩展中配置技能与智能体。'}
              </div>
            </div>
            <Badge variant={onboardingDone ? 'secondary' : 'outline'}>
              {onboardingDone ? '已完成' : '待确认'}
            </Badge>
            {!onboardingDone && (
              <Button size="sm" data-testid="general-onboarding-done" onClick={completeOnboarding}>
                我知道了
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.text}>
              <div className={styles.name}>部署信息</div>
              <div className={styles.description}>
                当前版本 v{APP_VERSION}；本机配置文件与账号凭据只保存在各自设备或服务端。
              </div>
            </div>
            <Server />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
