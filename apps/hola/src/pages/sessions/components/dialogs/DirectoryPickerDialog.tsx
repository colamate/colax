/**
 * @name DirectoryPickerDialog.tsx
 * @description 目录选择弹窗：浏览本机目录、返回上级并选择当前目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowUp, Folder, Home, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'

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
import { Spinner } from '@widget/ui/spinner'
import { api } from '@widget/api/api'
import type { DirectoryListing } from '@widget/api/interface/fs'
import { describe } from '@widget/lib/describe-error'
import styles from '@pages/sessions/components/dialogs/DirectoryPickerDialog.module.css'

/**
 * 目录选择弹窗：进入子目录后点击“选择此目录”确认，也可双击直接选择。
 *
 * @param props.open 是否打开
 * @param props.initialPath 初始目录；省略时从服务端主目录开始
 * @param props.onOpenChange 开关变化
 * @param props.onSelect 选中目录的绝对路径
 */
export function DirectoryPickerDialog(props: {
  open: boolean
  initialPath?: string
  onOpenChange: (open: boolean) => void
  onSelect: (path: string) => void
}): ReactElement {
  const { open, initialPath } = props
  const [listing, setListing] = useState<DirectoryListing | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [creatingBusy, setCreatingBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const seqRef = useRef(0)

  const load = useCallback(async (target?: string, fallbackToHome = false): Promise<void> => {
    const seq = ++seqRef.current
    setLoading(true)
    setError(null)
    try {
      const result = await api.listDirectories(target)
      if (seq === seqRef.current) setListing(result)
    } catch (caught) {
      if (seq !== seqRef.current) return
      // 历史会话可能残留本机路径等无效目录，目录选择器自动回退到个人/主目录。
      if (fallbackToHome && target !== undefined) {
        void load(undefined, false)
        return
      }
      setError(describe(caught))
    } finally {
      if (seq === seqRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setListing(null)
    setCreating(false)
    setNewName('')
    setCreateError(null)
    void load(initialPath, initialPath !== undefined)
  }, [open, initialPath, load])

  const submitCreate = async (): Promise<void> => {
    if (listing === null) return
    const name = newName.trim()
    if (name === '') {
      setCreateError('请输入目录名称')
      return
    }
    setCreatingBusy(true)
    setCreateError(null)
    try {
      await api.createDirectory({ parentPath: listing.path, name })
      setCreating(false)
      setNewName('')
      await load(listing.path)
    } catch (caught) {
      setCreateError(describe(caught))
    } finally {
      setCreatingBusy(false)
    }
  }

  const choose = (path: string): void => {
    props.onSelect(path)
    props.onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent
        className={`wgt-DirectoryPickerDialog ${styles.content}`}
        data-testid="directory-picker"
      >
        <DialogHeader>
          <DialogTitle>选择目录</DialogTitle>
          <DialogDescription>选择工作区将使用的目录；可在当前目录下新建文件夹。</DialogDescription>
        </DialogHeader>

        <div className={styles.toolbar}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={listing?.parent === null || listing?.parent === undefined || loading}
            onClick={() => void load(listing?.parent ?? undefined)}
          >
            <ArrowUp />
            上一级
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => void load()}
          >
            <Home />
            主目录
          </Button>
          <span className={styles.path} title={listing?.path ?? initialPath}>
            {listing?.path ?? initialPath ?? '主目录'}
          </span>
          {loading && (
            <span className={styles.loading} aria-label="正在加载目录">
              <Spinner />
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="directory-picker-new"
            disabled={listing === null || loading || creating}
            onClick={() => {
              setCreating(true)
              setNewName('')
              setCreateError(null)
            }}
          >
            <Plus />
            新建目录
          </Button>
        </div>

        {creating && (
          <form
            className={styles.createForm}
            onSubmit={(event) => {
              event.preventDefault()
              void submitCreate()
            }}
          >
            <Input
              autoFocus
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="输入新目录名称"
              aria-label="新目录名称"
              maxLength={128}
              disabled={creatingBusy}
            />
            <Button type="submit" size="sm" disabled={creatingBusy || newName.trim() === ''}>
              {creatingBusy ? '创建中…' : '创建'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={creatingBusy}
              onClick={() => {
                setCreating(false)
                setNewName('')
                setCreateError(null)
              }}
            >
              取消
            </Button>
          </form>
        )}

        {(error ?? createError) !== null && (
          <Alert variant="destructive">{error ?? createError}</Alert>
        )}

        <div className={styles.list} role="listbox" aria-label="子目录">
          {listing === null && loading && (
            <div className={styles.center}>
              <Spinner />
            </div>
          )}
          {listing !== null && listing.directories.length === 0 && !loading && (
            <p className={styles.empty}>此目录下没有子目录，可直接选择当前目录。</p>
          )}
          {listing?.directories.map((entry) => (
            <button
              key={entry.path}
              type="button"
              role="option"
              aria-selected="false"
              className={styles.item}
              data-testid="directory-picker-item"
              onClick={() => void load(entry.path)}
              onDoubleClick={() => choose(entry.path)}
            >
              <Folder />
              <span className={styles.itemName}>{entry.name}</span>
            </button>
          ))}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
            取消
          </Button>
          <Button
            type="button"
            data-testid="directory-picker-confirm"
            disabled={listing === null || loading}
            onClick={() => {
              if (listing !== null) choose(listing.path)
            }}
          >
            选择此目录
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
