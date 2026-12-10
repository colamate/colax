/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useRef, useState, type ReactElement } from 'react'

import { Archive, Copy, MoreHorizontal, Pencil, RotateCcw, Trash2 } from 'lucide-react'

import { Badge } from '@/widgets/ui/badge'
import { Button } from '@/widgets/ui/button'
import { Checkbox } from '@/widgets/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/widgets/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/widgets/ui/tooltip'
import { cx } from '@/widgets/lib/cx'
import type { GroupableSession } from '../../../widgets/lib/session-groups'
import styles from './SessionRow.module.css'

/**
 * 会话行：标题与时间；悬停时以「归档 + 更多」替代时间。
 * 已归档行置灰；选中行滚动到可见区域；双击标题重命名。
 */
export function SessionRow(props: {
  item: GroupableSession
  selected: boolean
  selectMode: boolean
  checked: boolean
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onRename(id: string): void
  onCopyId(id: string): void
  onArchive(id: string): void
  onUnarchive(id: string): void
  onDelete(id: string): void
}): ReactElement {
  const rowRef = useRef<HTMLDivElement>(null)
  const archived = props.item.status === 'archived'

  useEffect(() => {
    if (props.selected) {
      rowRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [props.selected])

  return (
    <div
      ref={rowRef}
      className={cx(styles.row, props.selected && styles.selected, archived && styles.archived)}
    >
      {props.selectMode && (
        <Checkbox
          className={styles.checkbox}
          checked={props.checked}
          onCheckedChange={(value) => props.onCheck(props.item.id, value === true)}
          aria-label={`选择 ${props.item.title}`}
        />
      )}
      <button
        type="button"
        className={styles.main}
        onClick={() => props.onSelect(props.item.id)}
        onDoubleClick={() => props.onRename(props.item.id)}
        title={props.item.title}
      >
        <span className={styles.titleWrap}>
          <MarqueeTitle title={props.item.title} />
          {archived && (
            <Badge variant="outline" className={styles.archivedBadge}>
              已归档
            </Badge>
          )}
        </span>
        <span className={styles.time}>
          {new Date(props.item.updatedAt).toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </button>
      {!props.selectMode && (
        <div className={styles.actions}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.actionButton}
                aria-label={archived ? '取消归档' : '归档会话'}
                onClick={() =>
                  archived ? props.onUnarchive(props.item.id) : props.onArchive(props.item.id)
                }
              >
                {archived ? <RotateCcw /> : <Archive />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{archived ? '取消归档' : '归档会话'}</TooltipContent>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={styles.actionButton}
                aria-label={`更多操作 ${props.item.title}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => props.onRename(props.item.id)}>
                <Pencil />
                重命名
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => props.onCopyId(props.item.id)}>
                <Copy />
                复制会话 ID
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {archived ? (
                <DropdownMenuItem onSelect={() => props.onUnarchive(props.item.id)}>
                  <RotateCcw />
                  取消归档
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => props.onArchive(props.item.id)}>
                  <Archive />
                  归档会话
                </DropdownMenuItem>
              )}
              <DropdownMenuItem variant="danger" onSelect={() => props.onDelete(props.item.id)}>
                <Trash2 />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  )
}

/**
 * 悬停标题跑马灯：标题被截断时，指针停留滚动到远端展示全文，离开后回到开头。
 */
function MarqueeTitle(props: { title: string }): ReactElement {
  const textRef = useRef<HTMLSpanElement>(null)
  const [offset, setOffset] = useState(0)

  const start = (): void => {
    const node = textRef.current
    if (node !== null && node.scrollWidth > node.clientWidth) {
      setOffset(node.scrollWidth - node.clientWidth)
    }
  }

  return (
    <span
      ref={textRef}
      className={cx(styles.title, offset > 0 && styles.titleReveal)}
      style={offset > 0 ? { transform: `translateX(-${offset}px)` } : undefined}
      onMouseEnter={start}
      onMouseLeave={() => setOffset(0)}
    >
      {props.title}
    </span>
  )
}
