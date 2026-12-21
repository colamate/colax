/**
 * @name RenameDialogs.tsx
 * @description 会话重命名弹窗：标题显示在历史列表和会话顶部。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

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
import styles from '@pages/sessions/components/dialogs/RenameDialogs.module.css'

/** 会话重命名弹窗：标题显示在历史列表和会话顶部。 */
export function SessionRenameDialog(props: {
  open: boolean
  value: string
  onValueChange: (value: string) => void
  onOpenChange: (open: boolean) => void
  onSave: () => void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className={`wgt-SessionRenameDialog ${styles.narrow}`}>
        <DialogHeader>
          <DialogTitle>重命名会话</DialogTitle>
          <DialogDescription>标题会显示在历史列表和会话顶部。</DialogDescription>
        </DialogHeader>
        <Input
          value={props.value}
          onChange={(event) => props.onValueChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              props.onSave()
            }
          }}
          maxLength={255}
          aria-label="会话标题"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={props.onSave}>保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** 工作区重命名弹窗：名称显示在工作区列表与会话属性中。 */
export function ProjectRenameDialog(props: {
  value: string | null
  onValueChange: (value: string) => void
  onOpenChange: (open: boolean) => void
  onSave: () => void
}): ReactElement {
  return (
    <Dialog open={props.value !== null} onOpenChange={props.onOpenChange}>
      <DialogContent className={`wgt-ProjectRenameDialog ${styles.narrow}`}>
        <DialogHeader>
          <DialogTitle>重命名工作区</DialogTitle>
          <DialogDescription>名称会显示在工作区列表与会话属性中。</DialogDescription>
        </DialogHeader>
        <Input
          value={props.value ?? ''}
          onChange={(event) => props.onValueChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              props.onSave()
            }
          }}
          maxLength={128}
          aria-label="工作区名称"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={props.onSave}>保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
