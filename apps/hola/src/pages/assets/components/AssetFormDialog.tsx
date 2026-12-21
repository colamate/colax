/**
 * @name AssetFormDialog.tsx
 * @description 资产新建 / 编辑弹窗：名称、类型相关字段与 JSON 配置。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FormEvent, ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { Checkbox } from '@widget/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { Textarea } from '@widget/ui/textarea'
import type { McpServerItem, SkillItem } from '@widget/api/interface/assets'
import type { AssetFormValues, AssetKind } from '@pages/assets/interface/types'
import styles from '@pages/assets/components/AssetFormDialog.module.css'

/**
 * 资产新建 / 编辑弹窗：名称、类型相关字段与 JSON 配置。
 * 提交校验（名称、JSON 格式）由调用方在 onSubmit 前完成。
 */
export function AssetFormDialog(props: {
  editing: { kind: AssetKind; id?: string } | null
  form: AssetFormValues
  error: string | null
  onFormChange: (form: AssetFormValues) => void
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}): ReactElement {
  const { editing, form } = props
  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <DialogContent className={`wgt-AssetFormDialog ${styles.content}`}>
        <DialogHeader>
          <DialogTitle>{editing?.id === undefined ? '新建资产' : '编辑资产'}</DialogTitle>
          <DialogDescription>Agents 是角色，Skills 是技能，MCP 是外部工具服务。</DialogDescription>
        </DialogHeader>
        <form className={styles.form} onSubmit={(event) => props.onSubmit(event)}>
          <div className={styles.field}>
            <Label htmlFor="asset-name">名称</Label>
            <Input
              id="asset-name"
              value={form.name}
              onChange={(event) => props.onFormChange({ ...form, name: event.target.value })}
              maxLength={128}
            />
          </div>
          {editing?.kind === 'skill' && (
            <div className={styles.field}>
              <Label>来源</Label>
              <Select
                value={form.source}
                onValueChange={(source: SkillItem['source']) =>
                  props.onFormChange({ ...form, source })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">本地</SelectItem>
                  <SelectItem value="builtin">内置</SelectItem>
                  <SelectItem value="registry">仓库</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {editing?.kind === 'mcp' && (
            <div className={styles.field}>
              <Label>传输方式</Label>
              <Select
                value={form.transport}
                onValueChange={(transport: McpServerItem['transport']) =>
                  props.onFormChange({ ...form, transport })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stdio">stdio</SelectItem>
                  <SelectItem value="http">HTTP</SelectItem>
                  <SelectItem value="sse">SSE</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {editing?.kind === 'agent' && (
            <div className={styles.field}>
              <Label htmlFor="asset-description">说明</Label>
              <Input
                id="asset-description"
                value={form.description}
                onChange={(event) =>
                  props.onFormChange({ ...form, description: event.target.value })
                }
                placeholder="一句话描述这个成员"
                maxLength={255}
              />
            </div>
          )}
          <div className={styles.field}>
            <Label htmlFor="asset-config">配置（JSON）</Label>
            <Textarea
              id="asset-config"
              rows={5}
              value={form.configText}
              onChange={(event) => props.onFormChange({ ...form, configText: event.target.value })}
              placeholder={'{\n  "command": "npx",\n  "args": ["-y", "server"]\n}'}
              className={styles.mono}
            />
          </div>
          <label className={styles.checkRow}>
            <Checkbox
              checked={form.enabled}
              onCheckedChange={(checked) =>
                props.onFormChange({ ...form, enabled: checked === true })
              }
            />
            启用
          </label>
          {props.error !== null && <div className={styles.error}>{props.error}</div>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose}>
              取消
            </Button>
            <Button type="submit">保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
