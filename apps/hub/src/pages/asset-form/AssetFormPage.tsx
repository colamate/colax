/**
 * @name AssetFormPage.tsx
 * @description 创建/编辑 Hub 资源表单：manifest JSON 编辑、密钥占位提示与提交审核。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Send } from 'lucide-react'

import { CATEGORY_LABELS, KIND_LABELS, SURFACE_LABELS } from '@common/config/labels'
import {
  ApiError,
  SECRET_HINT,
  createAsset,
  getAsset,
  splitTags,
  submitAsset,
  updateAsset,
  validateAssetForm,
  validateManifestText,
  type AssetFormValues,
  type FieldErrors,
  type HubAsset,
} from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { navigate } from '@widget/lib/router'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'
import page from '@widget/ui/Page.module.css'
import { ErrorState } from '@widget/ui/StateView'
import { Skeleton } from '@widget/ui/Skeleton'
import styles from './AssetFormPage.module.css'

export interface AssetFormPageProps {
  /** 编辑态资产 ID；缺省为创建。 */
  id?: string
}

const DEFAULT_MANIFESTS: Record<string, string> = {
  agent: JSON.stringify(
    { instructions: '描述 Agent 的工作方式', tools: [], modelPreference: null },
    null,
    2,
  ),
  skill: JSON.stringify(
    { content: '---\nname: my-skill\ndescription: 技能说明\n---\n\n在这里编写 SKILL.md 正文' },
    null,
    2,
  ),
  mcp: JSON.stringify(
    {
      transport: 'streamable-http',
      url: 'https://mcp.example.com/mcp',
      headers: { Authorization: '${HUB_SECRET:API_TOKEN}' },
    },
    null,
    2,
  ),
  template: JSON.stringify({ scene: 'dev', prompt: '场景模版提示词' }, null, 2),
}

const EMPTY_FORM: AssetFormValues = {
  kind: 'skill',
  name: '',
  displayName: '',
  description: '',
  category: 'general',
  tags: '',
  version: '1.0.0',
  surface: 'both',
  sourceUrl: '',
  manifestText: DEFAULT_MANIFESTS.skill ?? '',
  changelog: '',
}

function assetToForm(asset: HubAsset): AssetFormValues {
  return {
    kind: asset.kind,
    name: asset.name,
    displayName: asset.displayName,
    description: asset.description,
    category: asset.category,
    tags: asset.tags.join(', '),
    version: asset.version,
    surface: asset.surface,
    sourceUrl: asset.sourceUrl ?? '',
    manifestText: JSON.stringify(asset.manifest, null, 2),
    changelog: '',
  }
}

/**
 * 渲染资源创建与编辑表单；字段校验失败就地展示并保留已填内容。
 *
 * @param props 编辑态 ID
 * @returns 表单页面
 */
export function AssetFormPage({ id }: AssetFormPageProps) {
  const isEdit = id !== undefined
  const [values, setValues] = useState<AssetFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | undefined>()
  const [loading, setLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    if (id === undefined) return
    setLoading(true)
    setLoadError(undefined)
    try {
      const asset = await getAsset(id)
      if (asset.status !== 'draft' && asset.status !== 'rejected') {
        setLoadError('仅草稿或被驳回的资产可编辑；已发布资产请通过新版本入口变更')
        return
      }
      setValues(assetToForm(asset))
    } catch (caught) {
      setLoadError(describeApiError(caught))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  const setField = <K extends keyof AssetFormValues>(key: K, value: AssetFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  const buildPayload = () => {
    const checked = validateManifestText(values.manifestText, values.sourceUrl)
    return {
      manifest: checked.manifest ?? {},
      payload: {
        kind: values.kind,
        name: values.name.trim(),
        displayName: values.displayName.trim(),
        description: values.description.trim(),
        category: values.category,
        tags: splitTags(values.tags),
        version: values.version.trim(),
        surface: values.surface,
        sourceUrl: values.sourceUrl.trim() === '' ? null : values.sourceUrl.trim(),
        ...(isEdit ? {} : { changelog: values.changelog.trim() || null }),
      },
    }
  }

  const submit = async (andReview: boolean) => {
    setNotice(undefined)
    const fieldErrors = validateAssetForm(values)
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length > 0) {
      setNotice({ tone: 'error', text: '请修正标红的字段后再提交' })
      return
    }
    const { manifest, payload } = buildPayload()
    setSubmitting(true)
    try {
      let assetId = id
      if (isEdit && id !== undefined) {
        const { asset } = await updateAsset(id, payload)
        assetId = asset.id
      } else {
        const { asset } = await createAsset({ ...payload, manifest })
        assetId = asset.id
      }
      if (andReview && assetId !== undefined) {
        await submitAsset(assetId)
        setNotice({ tone: 'success', text: '已保存并提交审核' })
      } else {
        setNotice({ tone: 'success', text: isEdit ? '已保存修改' : '草稿已创建' })
      }
      await new Promise((resolve) => setTimeout(resolve, 350))
      navigate(`/assets/${assetId ?? ''}`)
    } catch (caught) {
      const message = describeApiError(caught)
      setNotice({ tone: 'error', text: message })
      if (caught instanceof ApiError && caught.code === 'HUB_SECRET_PLAINTEXT') {
        setErrors((prev) => ({ ...prev, manifest: message }))
      } else if (caught instanceof ApiError && caught.code === 'HUB_ASSET_NAME_TAKEN') {
        setErrors((prev) => ({ ...prev, name: message }))
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Skeleton count={2} />
  if (loadError !== undefined) {
    return <ErrorState message={loadError} onRetry={() => void load()} />
  }

  return (
    <div>
      <div className={page.pageHead}>
        <div className={page.titleRow}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/me')}>
            <ArrowLeft size={15} aria-hidden="true" />
            返回我的发布
          </Button>
          <h1 className={page.title}>{isEdit ? '编辑资源' : '发布新资源'}</h1>
          <p className={page.subtitle}>
            填写资源元信息与 manifest；审核通过后进入公开目录并支持 Hola 一键安装。
          </p>
        </div>
      </div>

      {notice === undefined ? null : (
        <div className={styles.notice}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <form
        className={page.panel}
        aria-label="资源表单"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit(false)
        }}
      >
        <div className={page.formGrid}>
          <Field htmlFor="asset-kind" label="类型">
            <select
              id="asset-kind"
              value={values.kind}
              disabled={isEdit}
              onChange={(event) => {
                const kind = event.target.value
                setValues((prev) => ({
                  ...prev,
                  kind,
                  manifestText: DEFAULT_MANIFESTS[kind] ?? prev.manifestText,
                }))
              }}
            >
              {Object.entries(KIND_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            htmlFor="asset-name"
            label="唯一名称"
            error={errors.name}
            hint="小写字母/数字/点/下划线/连字符，2-64 字"
          >
            <input
              id="asset-name"
              value={values.name}
              disabled={isEdit}
              aria-invalid={errors.name === undefined ? undefined : true}
              placeholder="例如 my-code-reviewer"
              onChange={(event) => setField('name', event.target.value)}
            />
          </Field>
          <Field htmlFor="asset-display-name" label="展示名称" error={errors.displayName}>
            <input
              id="asset-display-name"
              value={values.displayName}
              aria-invalid={errors.displayName === undefined ? undefined : true}
              placeholder="1-80 字"
              onChange={(event) => setField('displayName', event.target.value)}
            />
          </Field>
          <Field htmlFor="asset-category" label="分类">
            <select
              id="asset-category"
              value={values.category}
              onChange={(event) => setField('category', event.target.value)}
            >
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            htmlFor="asset-tags"
            label="标签"
            error={errors.tags}
            hint="逗号或空格分隔，最多 8 个"
          >
            <input
              id="asset-tags"
              value={values.tags}
              placeholder="开发, 代码审查"
              onChange={(event) => setField('tags', event.target.value)}
            />
          </Field>
          <Field htmlFor="asset-surface" label="适用运行端">
            <select
              id="asset-surface"
              value={values.surface}
              onChange={(event) => setField('surface', event.target.value)}
            >
              {Object.entries(SURFACE_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          {!isEdit && (
            <Field
              htmlFor="asset-version"
              label="版本号"
              error={errors.version}
              hint="语义化 x.y.z"
            >
              <input
                id="asset-version"
                value={values.version}
                aria-invalid={errors.version === undefined ? undefined : true}
                placeholder="1.0.0"
                onChange={(event) => setField('version', event.target.value)}
              />
            </Field>
          )}
          <Field
            htmlFor="asset-source"
            label="来源地址（可选）"
            error={errors.sourceUrl}
            hint="仅支持 https 公网地址"
          >
            <input
              id="asset-source"
              type="url"
              value={values.sourceUrl}
              aria-invalid={errors.sourceUrl === undefined ? undefined : true}
              placeholder="https://github.com/..."
              onChange={(event) => setField('sourceUrl', event.target.value)}
            />
          </Field>
          <div className={page.spanFull}>
            <Field htmlFor="asset-description" label="描述" error={errors.description}>
              <textarea
                id="asset-description"
                rows={3}
                value={values.description}
                aria-invalid={errors.description === undefined ? undefined : true}
                placeholder="不超过 500 字"
                onChange={(event) => setField('description', event.target.value)}
              />
            </Field>
          </div>
          <div className={page.spanFull}>
            <Field htmlFor="asset-manifest" label="Manifest JSON" error={errors.manifest}>
              <textarea
                id="asset-manifest"
                rows={12}
                className={styles.codeEditor}
                value={values.manifestText}
                aria-invalid={errors.manifest === undefined ? undefined : true}
                onChange={(event) => setField('manifestText', event.target.value)}
              />
            </Field>
            <p className={styles.secretTip}>
              {SECRET_HINT}；manifest 上限 256 KiB，MCP 命令禁止绝对路径与 shell 元字符。
            </p>
          </div>
          {!isEdit && (
            <div className={page.spanFull}>
              <Field htmlFor="asset-changelog" label="首个版本变更说明（可选）">
                <textarea
                  id="asset-changelog"
                  rows={2}
                  value={values.changelog}
                  onChange={(event) => setField('changelog', event.target.value)}
                />
              </Field>
            </div>
          )}
        </div>
        <div className={styles.footer}>
          <Button type="submit" loading={submitting}>
            {isEdit ? '保存修改' : '创建草稿'}
          </Button>
          <Button variant="secondary" loading={submitting} onClick={() => void submit(true)}>
            <Send size={15} aria-hidden="true" />
            保存并提交审核
          </Button>
          <Button variant="ghost" size="sm" onClick={() => navigate('/me')} disabled={submitting}>
            取消
          </Button>
        </div>
      </form>
    </div>
  )
}
