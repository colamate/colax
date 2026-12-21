/**
 * @name AutomationsPanel.tsx
 * @description 自动化任务面板：创建规则、立即运行、暂停/恢复、查看运行记录与删除。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Play, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactElement } from 'react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { Input } from '@/widgets/ui/input'
import { Textarea } from '@/widgets/ui/textarea'
import type { SettingsSectionProps } from '@/widgets/plugins'
import { api } from '../../../../widgets/api/api'
import type { AutomationItem } from '../../../../widgets/api/interface/automations'
import { describe } from '../../../../widgets/lib/describe-error'
import { permissionPresetLabel } from '../../../../common/config/permissions'
import styles from './AutomationsPanel.module.css'

function timeLabel(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString('zh-CN')
}

/** 自动化任务面板：创建规则、立即运行、暂停/恢复、查看运行记录与删除。 */
export function AutomationsPanel(props: SettingsSectionProps): ReactElement {
  const [items, setItems] = useState<AutomationItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [interval, setIntervalValue] = useState('60')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const result = await api.listAutomations()
      setItems(result.automations)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const create = async (): Promise<void> => {
    const minutes = Number(interval)
    if (title.trim() === '' || prompt.trim() === '') {
      setError('请填写任务名称和提示词')
      return
    }
    if (!Number.isFinite(minutes) || minutes < 1) {
      setError('间隔分钟数必须大于等于 1')
      return
    }
    setError(null)
    try {
      await api.createAutomation({
        title: title.trim(),
        prompt: prompt.trim(),
        intervalMinutes: Math.round(minutes),
        enabled: true,
      })
      setTitle('')
      setPrompt('')
      await load()
    } catch (caught) {
      setError(describe(caught))
    }
  }

  const run = async (item: AutomationItem): Promise<void> => {
    setBusyId(item.id)
    setError(null)
    try {
      const result = await api.runAutomation(item.id)
      setItems((current) =>
        current.map((entry) => (entry.id === item.id ? result.automation : entry)),
      )
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  const toggle = async (item: AutomationItem): Promise<void> => {
    setBusyId(item.id)
    setError(null)
    try {
      const result = await api.updateAutomation(item.id, { enabled: !item.enabled })
      setItems((current) =>
        current.map((entry) => (entry.id === item.id ? result.automation : entry)),
      )
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (item: AutomationItem): Promise<void> => {
    setBusyId(item.id)
    setError(null)
    try {
      await api.deleteAutomation(item.id)
      setItems((current) => current.filter((entry) => entry.id !== item.id))
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={`wgt-AutomationsPanel ${styles.panel}`} data-testid="automations-panel">
      <p className={styles.hint}>
        创建周期性自动任务规则；当前为本地触发记录（Host Schedule 执行接入后可派发到会话）。
        {props.preferences.defaultPermission === 'full-access' &&
          ` 新会话默认权限：${permissionPresetLabel(props.preferences.defaultPermission)}。`}
      </p>
      {error !== null && (
        <div className={styles.error} role="alert" data-testid="automations-error">
          {error}
        </div>
      )}
      <Card className={styles.card}>
        <CardContent className={styles.form}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="automation-title">
              任务名称
            </label>
            <Input
              id="automation-title"
              data-testid="automation-title"
              value={title}
              placeholder="例如：每日生成进度摘要"
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="automation-prompt">
              提示词
            </label>
            <Textarea
              id="automation-prompt"
              data-testid="automation-prompt"
              rows={2}
              value={prompt}
              placeholder="任务触发时要发送给会话的内容"
              onChange={(event) => setPrompt(event.target.value)}
            />
          </div>
          <div className={styles.inline}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="automation-interval">
                间隔（分钟）
              </label>
              <Input
                id="automation-interval"
                data-testid="automation-interval"
                type="number"
                min={1}
                value={interval}
                onChange={(event) => setIntervalValue(event.target.value)}
              />
            </div>
            <Button data-testid="automation-create" onClick={() => void create()}>
              <Plus />
              创建任务
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && items.length === 0 && <div className={styles.empty}>正在加载自动化任务…</div>}
      {!loading && items.length === 0 && (
        <div className={styles.empty}>暂无自动化任务，创建第一条规则开始使用。</div>
      )}
      <div className={styles.list}>
        {items.map((item) => (
          <Card key={item.id} className={styles.card} data-testid="automation-item">
            <CardContent className={styles.itemBody}>
              <div className={styles.itemHead}>
                <div className={styles.itemTitle}>{item.title}</div>
                <Badge
                  variant={item.enabled ? 'secondary' : 'outline'}
                  data-testid="automation-status"
                >
                  {item.enabled ? '已启用' : '已暂停'}
                </Badge>
              </div>
              <div className={styles.prompt}>{item.prompt}</div>
              <div className={styles.meta}>
                <span>每 {item.intervalMinutes} 分钟</span>
                <span>上次运行：{timeLabel(item.lastRunAt)}</span>
                <span>下次运行：{timeLabel(item.nextRunAt)}</span>
              </div>
              <div className={styles.actions}>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="automation-run"
                  disabled={busyId === item.id}
                  onClick={() => void run(item)}
                >
                  <Play />
                  立即运行
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="automation-toggle"
                  disabled={busyId === item.id}
                  onClick={() => void toggle(item)}
                >
                  {item.enabled ? '暂停' : '继续'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="automation-delete"
                  disabled={busyId === item.id}
                  onClick={() => void remove(item)}
                >
                  <Trash2 />
                  删除
                </Button>
              </div>
              {item.runs.length > 0 && (
                <ul className={styles.runs} data-testid="automation-runs">
                  {item.runs.slice(0, 3).map((runItem) => (
                    <li key={runItem.id} className={styles.run}>
                      <Badge variant={runItem.status === 'success' ? 'secondary' : 'destructive'}>
                        {runItem.status === 'success' ? '成功' : '失败'}
                      </Badge>
                      <span className={styles.runMessage}>{runItem.message}</span>
                      <span className={styles.runTime}>{timeLabel(runItem.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
