/**
 * @name desktop-setup.tsx
 * @description 桌面端首次启动模式选择与本地运行时启动状态门。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type FormEvent, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Spinner } from '@widget/ui/spinner'
import { Brand } from '@widget/module/brand/brand'
import {
  availableDesktopModes,
  isOnlineEdition,
  normalizeBaseUrl,
  readDesktopRuntimeConfig,
  writeDesktopRuntimeConfig,
  type DesktopStorageMode,
} from '@widget/platform/runtime-config'

import styles from '@pages/login/desktop-setup.module.css'

interface ModeOption {
  value: DesktopStorageMode
  title: string
  badge: string
  description: string
}

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    value: 'cloud',
    title: '云版本',
    badge: '云端 MySQL',
    description: '会话、消息与附件统一保存在云端服务器，可在不同设备继续同一份会话。',
  },
  {
    value: 'local',
    title: '本地版本',
    badge: '本地 SQLite',
    description: '桌面内置本地运行时，会话数据保存在本机 SQLite；账号仍通过云端注册与登录。',
  },
]

/** 桌面端首次启动：选择云版本或本地版本，并确认云端账号服务器地址。 */
export function DesktopSetup(props: {
  onComplete: (mode: DesktopStorageMode) => void
}): ReactElement {
  const initial = readDesktopRuntimeConfig()
  const [mode, setMode] = useState<DesktopStorageMode>(isOnlineEdition ? 'cloud' : initial.mode)
  const [cloudApiBase, setCloudApiBase] = useState(initial.cloudApiBase)
  const [error, setError] = useState<string | null>(null)
  const options = MODE_OPTIONS.filter((option) => availableDesktopModes().includes(option.value))

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const normalized = normalizeBaseUrl(cloudApiBase)
    if (normalized === undefined) {
      setError('请输入有效的云端服务器地址（以 http:// 或 https:// 开头）')
      return
    }
    setError(null)
    writeDesktopRuntimeConfig({
      initialized: true,
      mode: isOnlineEdition ? 'cloud' : mode,
      cloudApiBase: normalized,
    })
    props.onComplete(mode)
  }

  return (
    <div className={`compt-DesktopSetup ${styles.page}`} data-testid="desktop-setup">
      <Card className={styles.card}>
        <CardContent className={styles.body}>
          <div className={styles.intro}>
            <Brand />
            <h1 className={styles.title}>
              {isOnlineEdition ? '连接 Hola 在线版' : '选择 Hola 使用方式'}
            </h1>
            <p className={styles.subtitle}>
              {isOnlineEdition
                ? '在线版桌面端连接云端 Server，会话统一保存在云端 MySQL，并使用云端账号注册与登录。'
                : '云版本与本地版本使用同一套界面与云端账号；两种模式的数据相互独立，不会自动同步。'}
            </p>
          </div>

          <div
            className={styles.options}
            data-single={options.length === 1 ? 'true' : 'false'}
            role="radiogroup"
            aria-label="桌面端存储模式"
          >
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={mode === option.value}
                className={styles.option}
                data-active={mode === option.value ? 'true' : 'false'}
                onClick={() => setMode(option.value)}
              >
                <span className={styles.optionHead}>
                  <span className={styles.optionTitle}>{option.title}</span>
                  <span className={styles.optionBadge}>{option.badge}</span>
                </span>
                <span className={styles.optionDescription}>{option.description}</span>
              </button>
            ))}
          </div>

          <form className={styles.form} onSubmit={submit} noValidate>
            <div className={styles.field}>
              <Label htmlFor="desktopCloudApiBase">云端服务器地址</Label>
              <Input
                id="desktopCloudApiBase"
                name="cloudApiBase"
                placeholder="https://hola.example.com"
                value={cloudApiBase}
                onChange={(event) => setCloudApiBase(event.target.value)}
              />
              <p className={styles.hint}>
                注册、登录与云端版本会话均连接此地址；本地版本也通过它完成注册和登录。
              </p>
            </div>
            {error !== null && <Alert variant="destructive">{error}</Alert>}
            <Button type="submit" className={styles.submit}>
              进入 Hola
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/** 本地运行时启动中/失败时的全屏状态门。 */
export function DesktopRuntimeGate(props: {
  state: 'starting' | 'error'
  message?: string
  onRetry: () => void
}): ReactElement {
  return (
    <div className={`compt-DesktopRuntimeGate ${styles.gate}`} data-testid="desktop-runtime-gate">
      <Card className={styles.gateCard}>
        <CardContent className={styles.gateBody}>
          {props.state === 'starting' ? (
            <>
              <Spinner className={styles.gateSpinner} />
              <div className={styles.gateTitle}>正在启动本地运行时</div>
              <div className={styles.gateHint}>正在初始化本地 SQLite 与会话服务…</div>
            </>
          ) : (
            <>
              <div className={styles.gateTitle}>本地运行时启动失败</div>
              <Alert variant="destructive">{props.message ?? '本地服务未能就绪，请重试。'}</Alert>
              <Button type="button" onClick={props.onRetry}>
                重试启动
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
