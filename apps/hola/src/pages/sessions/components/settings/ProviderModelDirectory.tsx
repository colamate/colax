/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useState, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Spinner } from '@/widgets/ui/spinner'
import { api } from '../../../../widgets/api/api'
import type { ProviderItem } from '../../../../widgets/api/interface/providers'
import { describe } from '../../../../widgets/lib/describe-error'
import { formatContextWindow } from '../../lib/provider-models'
import type { ProviderModelFormItem } from '../../interface/types'
import styles from './ProviderPanel.module.css'

interface ProviderModelDirectoryProps {
  kind: ProviderItem['kind']
  baseUrl: string
  apiKey: string
  /** 编辑已存供应商时传入其 id，密钥留空也能用服务端已存密钥探测。 */
  providerId: string | null
  models: ProviderModelFormItem[]
  onChange: (models: ProviderModelFormItem[]) => void
  /** 单模型未声明容量时的回退（通常取供应商级 contextWindow）。 */
  fallbackContext: number | null
}

/**
 * 模型目录编辑器：现有模型可删可排序，探测到的端点模型可勾选并入。
 *
 * 对齐上游“获取可用模型 → 勾选 → 更新列表”：已在目录中的默认勾选，
 * 更新只追加新勾选，不删除已有；顺序即目录顺序。容量取条目覆盖，
 * 缺省时显示供应商级回退值。
 */
export function ProviderModelDirectory(props: ProviderModelDirectoryProps): ReactElement {
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [discovered, setDiscovered] = useState<string[] | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())

  const names = props.models.map((item) => item.model)

  const remove = (model: string): void => {
    props.onChange(props.models.filter((item) => item.model !== model))
  }

  const move = (model: string, delta: -1 | 1): void => {
    const index = props.models.findIndex((item) => item.model === model)
    const target = index + delta
    if (index < 0 || target < 0 || target >= props.models.length) {
      return
    }
    const next = [...props.models]
    const current = next[index]
    const other = next[target]
    if (current === undefined || other === undefined) {
      return
    }
    next[index] = other
    next[target] = current
    props.onChange(next)
  }

  const fetchModels = async (): Promise<void> => {
    setTesting(true)
    setError(null)
    setDiscovered(null)
    try {
      const result = await api.testProvider({
        kind: props.kind,
        baseUrl: props.baseUrl.trim() === '' ? null : props.baseUrl.trim(),
        apiKey: props.apiKey === '' ? null : props.apiKey,
        providerId: props.providerId,
      })
      if (!result.reachable) {
        setError(result.error ?? '连接失败')
        return
      }
      setDiscovered([...result.models])
      setChecked(new Set(result.models.filter((model) => names.includes(model))))
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setTesting(false)
    }
  }

  const toggle = (model: string): void => {
    setChecked((current) => {
      const next = new Set(current)
      if (next.has(model)) {
        next.delete(model)
      } else {
        next.add(model)
      }
      return next
    })
  }

  const adopt = (): void => {
    const merged = [...props.models]
    for (const model of discovered ?? []) {
      if (checked.has(model) && !merged.some((item) => item.model === model)) {
        merged.push({ model, contextWindow: null, maxOutput: null })
      }
    }
    props.onChange(merged)
    setDiscovered(null)
  }

  return (
    <div className={styles.field}>
      <div className={styles.directoryList}>
        {props.models.length === 0 && (
          <div className={styles.hint}>目录为空，可从下方探测添加。</div>
        )}
        {props.models.map((item) => {
          const context = formatContextWindow(item.contextWindow ?? props.fallbackContext)
          return (
            <div key={item.model} className={styles.directoryRow}>
              <span className={styles.directoryName}>{item.model}</span>
              {context !== '' && <span className={styles.directoryMeta}>{context}</span>}
              <button
                type="button"
                className={styles.miniButton}
                aria-label={`上移 ${item.model}`}
                onClick={() => move(item.model, -1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                className={styles.miniButton}
                aria-label={`下移 ${item.model}`}
                onClick={() => move(item.model, 1)}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                className={styles.miniButton}
                aria-label={`移除 ${item.model}`}
                onClick={() => remove(item.model)}
              >
                <X />
              </button>
            </div>
          )
        })}
      </div>
      <div className={styles.testBlock}>
        <Button
          type="button"
          variant="outline"
          onClick={() => void fetchModels()}
          disabled={testing}
        >
          {testing ? '探测中…' : '获取可用模型'}
        </Button>
        {testing && <Spinner />}
        {error !== null && <div className={styles.error}>{error}</div>}
        {discovered !== null && discovered.length === 0 && (
          <div className={styles.hint}>端点未返回模型列表，可手动确保默认模型填写正确。</div>
        )}
        {discovered !== null && discovered.length > 0 && (
          <div className={styles.testOk}>
            勾选要加入目录的模型（已在目录中的默认勾选）：
            <div>
              {discovered.slice(0, 30).map((model) => (
                <label key={model} className={styles.modelCheck}>
                  <input
                    type="checkbox"
                    checked={checked.has(model)}
                    onChange={() => toggle(model)}
                  />
                  <span className={styles.modelChip}>{model}</span>
                </label>
              ))}
            </div>
            <Button type="button" variant="outline" onClick={adopt}>
              更新目录
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
