/**
 * @name confirm-dialog.tsx
 * @description 受控的二次确认对话框，默认按危险操作处理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactNode } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/widgets/ui/alert-dialog'
import { buttonClass } from '@/widgets/ui/button'

/** 受控的二次确认对话框，默认按危险操作处理。 */
export function ConfirmDialog(props: {
  open: boolean
  title: string
  description?: ReactNode
  confirmText?: string
  cancelText?: string
  destructive?: boolean
  busy?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  return (
    <AlertDialog open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialogContent className="wgt-ConfirmDialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          {props.description !== undefined && (
            <AlertDialogDescription>{props.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={props.busy}>{props.cancelText ?? '取消'}</AlertDialogCancel>
          <AlertDialogAction
            disabled={props.busy}
            className={props.destructive === false ? buttonClass('default') : undefined}
            onClick={(event) => {
              event.preventDefault()
              props.onConfirm()
            }}
          >
            {props.busy === true ? '处理中…' : (props.confirmText ?? '确认')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
