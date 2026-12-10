/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useState, type ReactElement } from 'react'

import { Button } from '@/widgets/ui/button'
import { Spinner } from '@/widgets/ui/spinner'
import { api } from '../../../../widgets/api/api'
import type { ProviderItem, ProviderTestResult } from '../../../../widgets/api/interface/providers'
import { describe } from '../../../../widgets/lib/describe-error'
import styles from './ProviderPanel.module.css'

interface ProviderConnectionTestProps {
  kind: ProviderItem['kind']
  baseUrl: string
  apiKey: string
  /** 编辑已存供应商时传入其 id，密钥留空也能用服务端已存密钥测试。 */
  providerId: string | null
  onPickModel: (model: string) => void
}

/**
 * 供应商连通性测试：只读探针，验证网关并拉取模型列表。
 *
 * 成功后模型显示为可点击 chips，点选即填入表单的模型字段；
 * 失败只展示原因，不阻断保存（例如内网网关暂时不可达）。
 */
export function ProviderConnectionTest(props: ProviderConnectionTestProps): ReactElement {
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<ProviderTestResult | null>(null)

  const test = async (): Promise<void> => {
    setTesting(true)
    setResult(null)
    try {
      const next = await api.testProvider({
        kind: props.kind,
        baseUrl: props.baseUrl.trim() === '' ? null : props.baseUrl.trim(),
        apiKey: props.apiKey === '' ? null : props.apiKey,
        providerId: props.providerId,
      })
      setResult(next)
    } catch (caught) {
      setResult({ reachable: false, models: [], error: describe(caught) })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className={styles.testBlock}>
      <Button type="button" variant="outline" onClick={() => void test()} disabled={testing}>
        {testing ? '测试中…' : '测试连接'}
      </Button>
      {testing && <Spinner />}
      {result !== null &&
        (result.reachable ? (
          <div className={styles.testOk}>
            连接成功
            {result.models.length > 0
              ? ` · 发现 ${String(result.models.length)} 个模型，点击填入：`
              : ' · 未返回模型列表，可手动填写模型名。'}
            {result.models.slice(0, 12).map((model) => (
              <button
                key={model}
                type="button"
                className={styles.modelChip}
                onClick={() => props.onPickModel(model)}
              >
                {model}
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.error}>{result.error ?? '连接失败'}</div>
        ))}
    </div>
  )
}
