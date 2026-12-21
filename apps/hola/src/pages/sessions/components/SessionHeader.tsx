/**
 * @name SessionHeader.tsx
 * @description 会话页顶栏：标题（双击重命名）、副标题与操作入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import {
  Archive,
  Copy,
  Download,
  Keyboard,
  LayoutList,
  Link2,
  Menu,
  MoreHorizontal,
  PanelRight,
  Pencil,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@widget/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import styles from '@pages/sessions/components/SessionHeader.module.css'

/**
 * 会话页顶栏：标题（双击重命名）、副标题与操作入口。
 * 移动端额外展示打开会话列表按钮；无选中会话时只保留标题。
 */
export function SessionHeader(props: {
  mobile: boolean
  title: string
  subtitle: string
  needsModelConfig: boolean
  selectable: boolean
  archived: boolean
  activityLabel?: string | null
  onOpenSidebar: () => void
  onRename: () => void
  onOpenConfig: () => void
  onConfigureModel: () => void
  sessionPanelOpen: boolean
  onToggleSessionPanel: () => void
  rightbarOpen: boolean
  onToggleRightbar: () => void
  onOpenInspector: () => void
  onOpenShortcuts: () => void
  onOpenSettings: () => void
  onArchive: () => void
  onCopyId: () => void
  onCopyLink: () => void
  onExport: () => void
  onDelete: () => void
}): ReactElement {
  return (
    <header className={`wgt-SessionHeader ${styles.header}`} data-testid="session-header">
      <div className={styles.left}>
        {props.mobile && (
          <Button
            variant="ghost"
            size="iconSm"
            aria-label="打开会话列表"
            onClick={props.onOpenSidebar}
          >
            <Menu />
          </Button>
        )}
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <button
              type="button"
              className={styles.titleButton}
              onDoubleClick={props.onRename}
              onKeyDown={(event) => {
                // 单击只用于聚焦，避免误触重命名；键盘仍可 Enter / Space 进入编辑。
                if (props.selectable && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  props.onRename()
                }
              }}
              title={props.selectable ? '双击或按 Enter 重命名' : undefined}
            >
              <span className={styles.title}>{props.title}</span>
              {props.selectable && <Pencil className={styles.titlePencil} />}
            </button>
            {props.archived && <Badge variant="outline">已归档</Badge>}
          </div>
          {props.needsModelConfig ? (
            <button
              type="button"
              className={styles.subtitleButton}
              onClick={props.onConfigureModel}
            >
              {props.subtitle} · 配置模型
            </button>
          ) : (
            <div className={styles.subtitle}>{props.subtitle}</div>
          )}
        </div>
      </div>
      <div className={styles.right}>
        {props.activityLabel !== undefined &&
          props.activityLabel !== null &&
          props.activityLabel !== '' && (
            <Badge variant="secondary" data-testid="session-activity">
              {props.activityLabel}
            </Badge>
          )}
        {props.selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="iconSm"
                aria-label="会话面板"
                aria-expanded={props.sessionPanelOpen}
                data-testid="session-panel-toggle"
                onClick={props.onToggleSessionPanel}
              >
                <LayoutList />
              </Button>
            </TooltipTrigger>
            <TooltipContent>会话面板</TooltipContent>
          </Tooltip>
        )}
        {props.selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="iconSm"
                aria-label={props.rightbarOpen ? '收起右侧边栏' : '打开右侧边栏'}
                aria-expanded={props.rightbarOpen}
                onClick={props.onToggleRightbar}
              >
                <PanelRight />
              </Button>
            </TooltipTrigger>
            <TooltipContent>工作区文件</TooltipContent>
          </Tooltip>
        )}
        {props.selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="iconSm"
                aria-label="配置"
                data-testid="session-config"
                onClick={props.onOpenConfig}
              >
                <SlidersHorizontal />
              </Button>
            </TooltipTrigger>
            <TooltipContent>会话配置</TooltipContent>
          </Tooltip>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="iconSm"
              className={styles.iconButton}
              aria-label="更多操作"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {props.selectable && (
              <DropdownMenuItem onSelect={props.onRename}>
                <Pencil />
                重命名
              </DropdownMenuItem>
            )}
            {props.selectable && (
              <DropdownMenuItem onSelect={props.onOpenInspector}>
                <PanelRight />
                会话属性
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={props.onOpenShortcuts}>
              <Keyboard />
              快捷键
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onOpenSettings}>
              <Settings />
              应用设置
            </DropdownMenuItem>
            {props.selectable && (
              <>
                <DropdownMenuItem onSelect={props.onArchive}>
                  {props.archived ? <RotateCcw /> : <Archive />}
                  {props.archived ? '恢复会话' : '归档会话'}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onCopyId}>
                  <Copy />
                  复制会话 ID
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onCopyLink}>
                  <Link2 />
                  复制会话链接
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onExport}>
                  <Download />
                  导出会话
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="danger" onSelect={props.onDelete}>
                  <Trash2 />
                  删除会话
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
