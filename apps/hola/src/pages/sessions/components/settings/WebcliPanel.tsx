/**
 * @name WebcliPanel.tsx
 * @description 浏览器扩展设置：安装 WebCli_PRO Chrome 扩展、启动本地桥接服务并测试调用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Copy, Download, ExternalLink, FolderOpen, Play, RefreshCw, Square } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import type { SettingsSectionProps } from '@widget/plugins'
import { api } from '@widget/api/api'
import type { WebcliInstallInfo, WebcliStatus } from '@widget/api/interface/webcli'
import { copyText } from '@widget/lib/clipboard'
import { describe } from '@widget/lib/describe-error'
import {
  desktopInstallWebcliExtension,
  desktopOpenChromeExtensions,
  desktopRevealWebcliExtension,
  desktopWebcliInstallInfo,
  hasDesktopWebcliBridge,
  type DesktopWebcliInstallInfo,
} from '@widget/platform/webcli'
import styles from '@pages/sessions/components/settings/WebcliPanel.module.css'

function statusBadge(status: WebcliStatus | null): {
  label: string
  variant: 'secondary' | 'outline' | 'destructive' | 'success'
} {
  if (status === null) return { label: '检测中', variant: 'outline' }
  if (!status.enabled) return { label: '不可用', variant: 'outline' }
  if (status.extensionConnected) return { label: '已连接', variant: 'success' }
  if (status.daemonRunning) return { label: '等待扩展连接', variant: 'secondary' }
  return { label: '服务未启动', variant: 'outline' }
}

function extensionBadge(
  status: WebcliStatus | null,
  installed: boolean,
): { label: string; variant: 'secondary' | 'outline' | 'success' } {
  if (status?.extensionConnected === true) return { label: '已连接', variant: 'success' }
  if (installed) return { label: '已安装待连接', variant: 'secondary' }
  return { label: '未安装', variant: 'outline' }
}

/** 浏览器扩展设置：安装 WebCli_PRO Chrome 扩展、启动本地桥接服务并测试调用。 */
export function WebcliPanel(_props: SettingsSectionProps): ReactElement {
  const desktop = hasDesktopWebcliBridge()
  const [status, setStatus] = useState<WebcliStatus | null>(null)
  const [info, setInfo] = useState<WebcliInstallInfo | null>(null)
  const [desktopInfo, setDesktopInfo] = useState<DesktopWebcliInstallInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<string | null>(null)

  const load = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const [statusResult, infoResult] = await Promise.all([
        api.webcliStatus(),
        api.webcliInstallInfo(),
      ])
      setStatus(statusResult.webcli)
      setInfo(infoResult.webcli)
    } catch (caught) {
      setError(describe(caught))
    }
    if (desktop) {
      const local = await desktopWebcliInstallInfo().catch(() => undefined)
      if (local !== undefined) setDesktopInfo(local)
    }
    setLoading(false)
  }, [desktop])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = window.setInterval(() => {
      void api
        .webcliStatus()
        .then((result) => setStatus(result.webcli))
        .catch(() => undefined)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [])

  const run = async (key: string, action: () => Promise<void>): Promise<void> => {
    setBusy(key)
    setError(null)
    setNotice(null)
    try {
      await action()
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(null)
    }
  }

  const extensionDir = desktop
    ? (desktopInfo?.extensionDir ?? '未找到本地扩展资源（在线版桌面端不包含 WebCLI 运行时）')
    : (info?.installDir ?? info?.sourceDir ?? '尚未解析扩展目录')
  const installed = desktop ? desktopInfo?.installed === true : info?.installed === true
  const extBadge = extensionBadge(status, installed)
  const svcBadge = statusBadge(status)
  const enabled = status?.enabled !== false

  const startDaemonIfNeeded = async (): Promise<void> => {
    if (!enabled || status?.daemonRunning === true) return
    try {
      const started = await api.webcliStartDaemon()
      setStatus(started.webcli)
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const install = (): void => {
    void run('install', async () => {
      if (desktop) {
        const result = await desktopInstallWebcliExtension()
        if (result === undefined) {
          setNotice('当前环境不支持自动复制扩展，请手动选择扩展目录。')
          return
        }
        setDesktopInfo(result)
        await startDaemonIfNeeded()
        setNotice(
          result.openedChrome
            ? '已复制扩展并打开 Chrome 扩展页，请按下方步骤加载扩展目录。'
            : '已复制扩展，请手动打开 Chrome 扩展页加载扩展目录。',
        )
        return
      }
      const result = await api.webcliInstall()
      setInfo(result.webcli)
      await startDaemonIfNeeded()
      setNotice('已准备扩展目录，请在 Chrome 中加载该目录。')
    })
  }

  const openExtensions = (): void => {
    void run('open', async () => {
      if (desktop) {
        const opened = await desktopOpenChromeExtensions()
        if (opened === true) {
          setNotice('已打开 Chrome 扩展页。')
          return
        }
      }
      await copyText('chrome://extensions')
      setNotice('已复制 chrome://extensions，请在 Chrome 地址栏打开。')
    })
  }

  const reveal = (): void => {
    void run('reveal', async () => {
      const path = await desktopRevealWebcliExtension()
      if (path === undefined) {
        setNotice('当前环境不支持打开文件夹，请手动复制扩展路径。')
        return
      }
      setNotice(`已在文件管理器中定位：${path}`)
    })
  }

  const startDaemon = (): void => {
    void run('start', async () => {
      const result = await api.webcliStartDaemon()
      setStatus(result.webcli)
      setNotice('WebCLI 本地桥接服务已启动。')
    })
  }

  const stopDaemon = (): void => {
    void run('stop', async () => {
      const result = await api.webcliStopDaemon()
      setStatus(result.webcli)
      setNotice('WebCLI 本地桥接服务已停止。')
    })
  }

  const restartDaemon = (): void => {
    void run('restart', async () => {
      await api.webcliStopDaemon()
      const result = await api.webcliStartDaemon()
      setStatus(result.webcli)
      setNotice('WebCLI 本地桥接服务已重启。')
    })
  }

  const refresh = (): void => {
    void run('refresh', async () => {
      const result = await api.webcliStatus()
      setStatus(result.webcli)
      setNotice('状态已刷新。')
    })
  }

  const testCommand = (): void => {
    void run('test', async () => {
      const result = await api.webcliCommand({
        action: 'exec',
        session: 'hola',
        code: 'location.href',
      })
      setTestResult(JSON.stringify(result.result, null, 2))
      setNotice('WebCLI 调用成功。')
    })
  }

  return (
    <div className={`wgt-WebcliPanel ${styles.panel}`} data-testid="webcli-settings">
      <p className={styles.hint}>
        安装 WebCli_PRO Chrome 扩展并启动本地桥接服务后，Hola 可以直接调用你已登录的 Chrome
        完成网页操作；对话中的 Agent 也会获得 webcli_status / webcli_command / webcli_cli 工具。
      </p>

      {error !== null && (
        <div className={styles.error} role="alert" data-testid="webcli-error">
          {error}
        </div>
      )}
      {notice !== null && (
        <div className={styles.notice} data-testid="webcli-notice">
          {notice}
        </div>
      )}
      {!enabled && (
        <div className={styles.notice} data-testid="webcli-disabled">
          当前部署未启用本地 WebCLI 桥接（云端模式请切换到桌面本地模式，或使用本地开发服务器）。
        </div>
      )}

      <div className={styles.stack}>
        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.head}>
              <div className={styles.text}>
                <div className={styles.name}>1. 安装 Chrome 插件</div>
                <div className={styles.description}>
                  {desktop
                    ? '点击「安装到 Chrome」会复制扩展并打开 Chrome 扩展页；随后按步骤加载扩展目录。'
                    : '点击「准备扩展目录」会复制扩展文件；随后在 Chrome 中加载该目录。'}
                </div>
              </div>
              <Badge variant={extBadge.variant} data-testid="webcli-extension-badge">
                {extBadge.label}
              </Badge>
            </div>
            <div className={styles.pathRow}>
              <code className={styles.path} data-testid="webcli-extension-path">
                {extensionDir}
              </code>
              <Button
                variant="outline"
                size="sm"
                data-testid="webcli-copy-path"
                onClick={() => void copyText(extensionDir)}
              >
                <Copy />
                复制路径
              </Button>
            </div>
            <ol className={styles.steps}>
              {(
                info?.steps ?? [
                  '打开 Chrome 扩展页并开启「开发者模式」',
                  '点击「加载已解压的扩展程序」，选择扩展目录',
                  '确认扩展已启用后回到 Hola 刷新状态',
                ]
              ).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className={styles.actions}>
              <Button
                size="sm"
                data-testid="webcli-install-button"
                disabled={busy !== null || !enabled || status === null}
                onClick={install}
              >
                <Download />
                {desktop ? '安装到 Chrome' : '准备扩展目录'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="webcli-open-extensions"
                disabled={busy !== null}
                onClick={openExtensions}
              >
                <ExternalLink />
                打开扩展页
              </Button>
              {desktop && (
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="webcli-reveal"
                  disabled={busy !== null}
                  onClick={reveal}
                >
                  <FolderOpen />
                  打开文件夹
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.head}>
              <div className={styles.text}>
                <div className={styles.name}>2. 本地桥接服务</div>
                <div className={styles.description}>
                  daemon 监听 127.0.0.1:{status?.port ?? info?.port ?? 19825}，Chrome
                  扩展会自动连接。
                </div>
              </div>
              <Badge variant={svcBadge.variant} data-testid="webcli-status-badge">
                {svcBadge.label}
              </Badge>
            </div>
            <dl className={styles.meta}>
              <div>
                <dt>服务状态</dt>
                <dd>{status?.daemonRunning === true ? '运行中' : '未启动'}</dd>
              </div>
              <div>
                <dt>扩展版本</dt>
                <dd>{status?.extensionVersion ?? info?.extensionVersion ?? '—'}</dd>
              </div>
              <div>
                <dt>服务版本</dt>
                <dd>{status?.daemonVersion ?? '—'}</dd>
              </div>
              <div>
                <dt>Profile</dt>
                <dd>{status?.contextId ?? '—'}</dd>
              </div>
            </dl>
            {status?.error !== null && status?.error !== undefined && (
              <div className={styles.description}>{status.error}</div>
            )}
            <div className={styles.actions}>
              <Button
                size="sm"
                data-testid="webcli-start-daemon"
                disabled={busy !== null || !enabled || status?.daemonRunning === true}
                onClick={startDaemon}
              >
                <Play />
                启动服务
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="webcli-restart-daemon"
                disabled={busy !== null || !enabled}
                onClick={restartDaemon}
              >
                <RefreshCw />
                重启服务
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="webcli-stop-daemon"
                disabled={busy !== null || !enabled || status?.daemonRunning !== true}
                onClick={stopDaemon}
              >
                <Square />
                停止服务
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="webcli-refresh"
                disabled={busy !== null}
                onClick={refresh}
              >
                <RefreshCw />
                刷新状态
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className={styles.card}>
          <CardContent className={styles.body}>
            <div className={styles.head}>
              <div className={styles.text}>
                <div className={styles.name}>3. 测试调用</div>
                <div className={styles.description}>
                  通过 Hola 服务端向 WebCLI 发送一次只读求值，验证扩展与 daemon 链路是否畅通。
                </div>
              </div>
              {loading && <Badge variant="outline">加载中</Badge>}
            </div>
            <div className={styles.actions}>
              <Button
                size="sm"
                data-testid="webcli-test-command"
                disabled={busy !== null || !enabled || status?.extensionConnected !== true}
                onClick={testCommand}
              >
                <Play />
                测试调用
              </Button>
            </div>
            {testResult !== null && (
              <pre className={styles.result} data-testid="webcli-test-result">
                {testResult}
              </pre>
            )}
            <div className={styles.description}>
              连接成功后，在对话里直接说「用浏览器打开 example.com 并读取标题」即可让 Agent 调用
              WebCLI。
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
