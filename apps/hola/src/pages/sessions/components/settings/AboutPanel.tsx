/**
 * @name AboutPanel.tsx
 * @description 关于：集中展示版本、部署形态与服务器连接状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Spinner } from '@widget/ui/spinner'
import { APP_VERSION } from '@common/config/app-meta'
import { api } from '@widget/api/api'
import { platform } from '@widget/platform'
import { stopLocalRuntime } from '@widget/platform/local-runtime'
import {
  isOnlineEdition,
  normalizeBaseUrl,
  readDesktopRuntimeConfig,
  writeDesktopRuntimeConfig,
  type DesktopStorageMode,
} from '@widget/platform/runtime-config'
import styles from '@pages/sessions/components/settings/AboutPanel.module.css'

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
  const [runtimeConfig, setRuntimeConfig] = useState(readDesktopRuntimeConfig)
  const [cloudDraft, setCloudDraft] = useState(runtimeConfig.cloudApiBase)
  const [modeError, setModeError] = useState<string | null>(null)
  const [pendingMode, setPendingMode] = useState<DesktopStorageMode | null>(null)
  const isDesktop = platform.name === 'desktop'

  const persistCloudBase = (): string | null => {
    const normalized = normalizeBaseUrl(cloudDraft)
    if (normalized === undefined) {
      setModeError('请输入有效的云端服务器地址（以 http:// 或 https:// 开头）')
      return null
    }
    setModeError(null)
    return normalized
  }

  const saveCloudBase = (): void => {
    const normalized = persistCloudBase()
    if (normalized === null) return
    const next = writeDesktopRuntimeConfig({ cloudApiBase: normalized })
    setRuntimeConfig(next)
    setCloudDraft(next.cloudApiBase)
    if (isDesktop) {
      // 云地址决定云端会话与本地运行时校验目标；重新加载以按新地址重建连接。
      window.location.reload()
    }
  }

  const confirmSwitchMode = async (): Promise<void> => {
    if (pendingMode === null) return
    const normalized = persistCloudBase()
    if (normalized === null) {
      setPendingMode(null)
      return
    }
    if (pendingMode === 'cloud') {
      // 切回云版本时停止本地 SQLite sidecar，保证云版本不残留本地运行时。
      await stopLocalRuntime()
    }
    writeDesktopRuntimeConfig({
      initialized: true,
      mode: pendingMode,
      cloudApiBase: normalized,
    })
    setPendingMode(null)
    // 切换存储后端后重新初始化平台适配器与会话加载，避免混用两套数据。
    window.location.reload()
  }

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

  const modeLabel = isOnlineEdition
    ? '在线版桌面端 · 云端 MySQL'
    : isDesktop
      ? runtimeConfig.mode === 'local'
        ? '本地版本 · 本地 SQLite'
        : '云版本 · 云端 MySQL'
      : '云版本 · 云端 MySQL'
  const nextMode: DesktopStorageMode = runtimeConfig.mode === 'local' ? 'cloud' : 'local'

  return (
    <div className={`wgt-AboutPanel ${styles.panel}`}>
      <div className={styles.head}>
        <div className={styles.title}>关于</div>
        <div className={styles.hint}>当前客户端的版本、部署形态、存储模式与服务器连接信息。</div>
      </div>

      {isDesktop && (
        <Card className={styles.modeCard}>
          <CardContent className={styles.modeBody}>
            <div className={styles.modeHead}>
              <div>
                <div className={styles.label}>存储模式</div>
                <div className={styles.value} data-testid="about-storage-mode">
                  {modeLabel}
                </div>
              </div>
              <Badge
                variant={
                  !isOnlineEdition && runtimeConfig.mode === 'local' ? 'secondary' : 'outline'
                }
              >
                {!isOnlineEdition && runtimeConfig.mode === 'local' ? '本地 SQLite' : '云端 MySQL'}
              </Badge>
            </div>
            <div className={styles.note}>
              {isOnlineEdition
                ? '在线版桌面端只连接云端 Server，会话、消息与附件保存在云端数据库；本机不打包本地运行时。'
                : runtimeConfig.mode === 'local'
                  ? '会话、消息与附件保存在本机 SQLite，由桌面内置本地运行时管理；注册与登录仍走云端。'
                  : '会话、消息与附件保存在云端数据库；本机不创建会话 SQLite 数据库。'}
            </div>
            <div className={styles.fieldRow}>
              <Label htmlFor="aboutCloudApiBase">云端服务器地址</Label>
              <div className={styles.fieldControls}>
                <Input
                  id="aboutCloudApiBase"
                  value={cloudDraft}
                  placeholder="https://hola.example.com"
                  onChange={(event) => setCloudDraft(event.target.value)}
                />
                <Button type="button" variant="outline" size="sm" onClick={saveCloudBase}>
                  保存地址
                </Button>
              </div>
              <p className={styles.note}>
                注册、登录与云端版本会话连接此地址；本地版本也通过它完成注册与登录。
              </p>
            </div>
            {modeError !== null && <div className={styles.modeError}>{modeError}</div>}
            {!isOnlineEdition && (
              <div className={styles.modeActions}>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setPendingMode(nextMode)}
                  data-testid="about-switch-mode"
                >
                  切换到{nextMode === 'local' ? '本地版本' : '云版本'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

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
      <ConfirmDialog
        open={pendingMode !== null}
        title={pendingMode === 'local' ? '切换到本地版本？' : '切换到云版本？'}
        description="云版本与本地版本使用独立存储，切换后不会自动迁移或同步已有会话数据。当前模式的会话仍保留在原存储中，可切回查看。"
        confirmText="切换并重新加载"
        onOpenChange={(open) => {
          if (!open) setPendingMode(null)
        }}
        onConfirm={() => void confirmSwitchMode()}
      />
    </div>
  )
}
