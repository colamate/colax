/**
 * @name SessionRow.tsx
 * @description 会话行：标题与时间；悬停时以「归档 + 更多」替代时间。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Fragment, useEffect, useRef, useState, type ReactElement } from 'react'

import { Archive, CircleAlert, MoreHorizontal, Pin, RotateCcw } from 'lucide-react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Checkbox } from '@widget/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@widget/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import { cx } from '@widget/lib/cx'
import type { GroupableSession } from '@widget/lib/session-groups'
import { useProviders } from '@pages/sessions/module/data/provider-store'
import {
  formatRelativeTime,
  formatSessionTime,
  sessionModelView,
  sessionRuntimeView,
  sessionStatusView,
} from '@pages/sessions/lib/session-content'
import { useContributions } from '@widget/plugins/react'
import { sessionReferenceToken } from '@pages/sessions/lib/input-references'
import { sessionRowActions } from '@pages/sessions/lib/sidebar-registry'
import styles from '@pages/sessions/components/SessionRow.module.css'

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
  onPin(id: string): void
  onUnpin(id: string): void
  onCopyId(id: string): void
  onFork(id: string): void
  onExport(id: string): void
  onArchive(id: string): void
  onUnarchive(id: string): void
  onDelete(id: string): void
}): ReactElement {
  const rowRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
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
  const pinned = props.item.pinned === true
  const runtime = sessionRuntimeView(props.item.runtimeState, props.item.lastError)
  const rowActionContributions = useContributions('session.row.action')
  const menuActions = sessionRowActions(
    { archived, pinned },
    {
      onRename: props.onRename,
      onPin: props.onPin,
      onUnpin: props.onUnpin,
      onCopyId: props.onCopyId,
      onFork: props.onFork,
      onExport: props.onExport,
      onArchive: props.onArchive,
      onUnarchive: props.onUnarchive,
      onDelete: props.onDelete,
    },
    rowActionContributions,
  )

  useEffect(() => {
    if (props.selected) {
      rowRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [props.selected])

  return (
    <div
      ref={rowRef}
      className={cx(
        'wgt-SessionRow',
        styles.row,
        props.selected && styles.selected,
        archived && styles.archived,
        menuOpen && styles.menuOpen,
      )}
      draggable={!props.selectMode}
      onDragStart={(event) => {
        if (props.selectMode) {
          event.preventDefault()
          return
        }
        event.dataTransfer.effectAllowed = 'copy'
        event.dataTransfer.setData(
          'application/x-hola-session',
          JSON.stringify({ id: props.item.id, title: props.item.title }),
        )
        event.dataTransfer.setData('text/plain', sessionReferenceToken(props.item.id))
      }}
    >
      {props.selectMode && (
        <Checkbox
          className={styles.checkbox}
          checked={props.checked}
          onCheckedChange={(value) => props.onCheck(props.item.id, value === true)}
          aria-label={`选择 ${props.item.title}`}
        />
      )}
      {!props.selectMode && runtime !== null && (
        <span
          className={cx(
            styles.runtime,
            runtime.tone === 'running' ? styles.runtimeRunning : styles.runtimeError,
          )}
          title={runtime.title}
          role="img"
          aria-label={runtime.title}
          data-motion-essential={runtime.tone === 'running' ? '' : undefined}
        >
          {runtime.tone === 'running' ? (
            <span className={styles.runtimeSpinner} data-testid="session-running-indicator" />
          ) : (
            <CircleAlert />
          )}
        </span>
      )}
      <button
        type="button"
        className={cx(styles.main, props.selectMode && styles.mainSelecting)}
        onClick={() => props.onSelect(props.item.id)}
        onDoubleClick={() => props.onRename(props.item.id)}
        title={`${props.item.title} · ${model.combined} · ${formatSessionTime(props.item.updatedAt)}`}
      >
        <span className={styles.titleWrap}>
          {pinned && (
            <span className={styles.pinIcon} title="已置顶">
              <Pin />
            </span>
          )}
          <MarqueeTitle title={props.item.title} />
          {archived && (
            <Badge variant={status.variant} className={styles.archivedBadge}>
              {status.label}
            </Badge>
          )}
        </span>
        <span className={styles.time}>{formatRelativeTime(props.item.updatedAt)}</span>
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
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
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
