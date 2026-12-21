/**
 * @name ProjectDialog.tsx
 * @description 工作区添加 / 编辑弹窗：目录必须为已存在的绝对路径。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type FormEvent, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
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
import type { ProjectItem } from '@widget/api/interface/projects'
import type { ProjectValues } from '@pages/sessions/interface/types'
import styles from '@pages/sessions/components/dialogs/ProjectDialog.module.css'

/** 工作区添加 / 编辑弹窗：目录必须为已存在的绝对路径。 */
export function ProjectDialog(props: {
  open: boolean
  initial?: ProjectItem | null
  onOpenChange: (open: boolean) => void
  onSubmit: (values: ProjectValues) => void
}): ReactElement {
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const editing = props.initial ?? null

  useEffect(() => {
    if (props.open) {
      setName(editing?.name ?? '')
      setPath(editing?.path ?? '')
      setDescription(editing?.description ?? '')
      setError(null)
    }
  }, [props.open, editing?.name, editing?.path, editing?.description])

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (name.trim() === '') {
      setError('请输入工作区名称')
      return
    }
    if (!/^(?:\/|[A-Za-z]:[\\/])/.test(path.trim())) {
      setError('请输入绝对路径')
      return
    }
    setError(null)
    props.onSubmit({
      name: name.trim(),
      path: path.trim(),
      ...(description.trim() === '' ? {} : { description: description.trim() }),
    })
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="wgt-ProjectDialog">
        <DialogHeader>
          <DialogTitle>{editing === null ? '添加工作区' : '编辑工作区属性'}</DialogTitle>
          <DialogDescription>工作区用于聚合会话，目录应为已存在的绝对路径。</DialogDescription>
        </DialogHeader>
        <form className={styles.form} onSubmit={submit}>
          <div className={styles.field}>
            <Label htmlFor="project-name">工作区名称</Label>
            <Input
              id="project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：Colax"
              maxLength={128}
            />
          </div>
          <div className={styles.field}>
            <Label htmlFor="project-path">文件目录</Label>
            <Input
              id="project-path"
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder="/Users/you/project"
              maxLength={700}
            />
          </div>
          <div className={styles.field}>
            <Label htmlFor="project-description">说明</Label>
            <Input
              id="project-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="可选"
              maxLength={255}
            />
          </div>
          {error !== null && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit">{editing === null ? '创建' : '保存'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
