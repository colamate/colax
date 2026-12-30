/**
 * @name SessionHeader.tsx
 * @description 会话页顶栏：标题（双击重命名）、副标题与当前会话的三个专属入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Folder, Menu, PanelRight, Pencil, SlidersHorizontal } from 'lucide-react'

import { Badge } from '@widget/ui/badge'
import { Button } from '@widget/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@widget/ui/tooltip'
import styles from '@pages/sessions/components/SessionHeader.module.css'

/**
 * 会话顶栏只保留与当前会话直接相关的三个入口：会话属性、工作区文件、会话配置。
 * 会话管理动作（删除/归档/重命名/导出等）唯一归属会话列表行「更多」；
 * 应用设置与快捷键唯一归属个人菜单。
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
  inspectorOpen: boolean
  onToggleInspector: () => void
  rightbarOpen: boolean
  onToggleRightbar: () => void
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
                aria-label="会话属性"
                aria-expanded={props.inspectorOpen}
                data-testid="session-inspector-toggle"
                onClick={props.onToggleInspector}
              >
                <PanelRight />
              </Button>
            </TooltipTrigger>
            <TooltipContent>会话属性</TooltipContent>
          </Tooltip>
        )}
        {props.selectable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="iconSm"
                aria-label="工作区文件"
                aria-expanded={props.rightbarOpen}
                data-testid="rightbar-toggle"
                onClick={props.onToggleRightbar}
              >
                <Folder />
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
                className={styles.iconButton}
                aria-label="会话配置"
                data-testid="session-config"
                onClick={props.onOpenConfig}
              >
                <SlidersHorizontal />
              </Button>
            </TooltipTrigger>
            <TooltipContent>会话配置</TooltipContent>
          </Tooltip>
        )}
      </div>
    </header>
  )
}
