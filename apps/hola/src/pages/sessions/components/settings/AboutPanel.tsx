/**
 * @name AboutPanel.tsx
 * @description 关于：集中展示版本、部署形态与服务器连接状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { Card, CardContent } from '@/widgets/ui/card'
import { Spinner } from '@/widgets/ui/spinner'
import { APP_VERSION } from '../../../../common/config/app-meta'
import { api } from '../../../../widgets/api/api'
import { platform } from '../../../../widgets/platform'
import styles from './AboutPanel.module.css'

type HealthState =
  | { status: 'loading' }
  | { status: 'online'; env: string; uptime: number }
  | { status: 'offline'; message: string }

const DEPLOY_LABELS: Record<string, string> = {
  web: '网页版',
  docker: 'Docker 容器',
  desktop: '桌面应用',
}

/**
 * 关于：集中展示版本、部署形态与服务器连接状态。
 * 连接状态来自 `/healthz` 探针，替代原先顶栏的绿色圆点。
 */
export function AboutPanel(): ReactElement {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' })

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

  return (
    <div className={`wgt-AboutPanel ${styles.panel}`}>
      <div className={styles.head}>
        <div className={styles.title}>关于</div>
        <div className={styles.hint}>当前客户端的版本、部署形态与服务器连接信息。</div>
      </div>

      <div className={styles.cards}>
        <Card className={styles.card}>
          <CardContent className={styles.cardBody}>
            <div className={styles.label}>应用版本</div>
            <div className={styles.value}>v{APP_VERSION}</div>
            <div className={styles.note}>随发版自动更新，与服务器一致。</div>
          </CardContent>
        </Card>

        <Card className={styles.card}>
          <CardContent className={styles.cardBody}>
            <div className={styles.label}>部署形态</div>
            <div className={styles.value}>
              {DEPLOY_LABELS[platform.deployType] ?? platform.deployType}
            </div>
            <div className={styles.note}>由构建目标决定：网页、容器或桌面外壳。</div>
          </CardContent>
        </Card>

        <Card className={styles.card}>
          <CardContent className={styles.cardBody}>
            <div className={styles.label}>服务器连接</div>
            <div className={styles.statusRow}>
              <span
                className={styles.dot}
                data-state={health.status === 'online' ? 'online' : 'offline'}
                aria-hidden
              />
              <span className={styles.value}>
                {health.status === 'loading' ? '检测中…' : null}
                {health.status === 'online' ? '已连接' : null}
                {health.status === 'offline' ? '未连接' : null}
              </span>
              {health.status === 'loading' && <Spinner className={styles.spinner} />}
            </div>
            <div className={styles.note}>
              {health.status === 'online'
                ? `服务运行 ${String(Math.floor(health.uptime / 60))} 分钟 · 环境 ${health.env}`
                : null}
              {health.status === 'offline' ? health.message : null}
              {health.status === 'loading' ? '正在请求健康探针…' : null}
            </div>
            <div className={styles.address}>{platform.apiBase}</div>
            <button type="button" className={styles.retry} onClick={() => void probe()}>
              重新检测
            </button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
