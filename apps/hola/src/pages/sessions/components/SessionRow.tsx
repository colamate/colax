/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Fragment, useEffect, useRef, useState, type ReactElement } from 'react'

import { Archive, MoreHorizontal, RotateCcw } from 'lucide-react'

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
import { useProviders } from '../module/data/provider-store'
import {
  formatSessionTime,
  sessionModelView,
  sessionRuntimeView,
  sessionStatusView,
} from '../lib/session-content'
import { sessionRowActions } from '../lib/sidebar-registry'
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
  const { providers } = useProviders()
  const status = sessionStatusView(props.item.status ?? 'active')
  const model = sessionModelView(
    {
      providerKind: props.item.providerKind ?? null,
      model: props.item.model ?? null,
    },
    providers,
  )
  const archived = props.item.status === 'archived'
  const runtime = sessionRuntimeView(props.item.runtimeState, props.item.lastError)
  const menuActions = sessionRowActions(archived, {
    onRename: props.onRename,
    onCopyId: props.onCopyId,
    onArchive: props.onArchive,
    onUnarchive: props.onUnarchive,
    onDelete: props.onDelete,
  })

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
        title={`${props.item.title} · ${model.combined}`}
      >
        <span className={styles.titleWrap}>
          {runtime !== null && (
            <span className={styles.runtime} title={runtime.title} aria-label={runtime.title}>
              <span
                className={cx(
                  styles.runtimeDot,
                  runtime.tone === 'running' ? styles.runtimeRunning : styles.runtimeError,
                )}
                data-motion-essential={runtime.tone === 'running' ? '' : undefined}
              />
              <span
                className={cx(
                  styles.runtimeLabel,
                  runtime.tone === 'error' && styles.runtimeErrorLabel,
                )}
              >
                {runtime.label}
              </span>
            </span>
          )}
          <MarqueeTitle title={props.item.title} />
          {archived && (
            <Badge variant={status.variant} className={styles.archivedBadge}>
              {status.label}
            </Badge>
          )}
        </span>
        <span className={styles.time}>{formatSessionTime(props.item.updatedAt)}</span>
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
              {menuActions.map((action) => (
                <Fragment key={action.id}>
                  {action.separatorBefore === true && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    variant={action.danger === true ? 'danger' : undefined}
                    onSelect={() => action.run(props.item.id)}
                  >
                    <action.icon />
                    {action.label}
                  </DropdownMenuItem>
                </Fragment>
              ))}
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
