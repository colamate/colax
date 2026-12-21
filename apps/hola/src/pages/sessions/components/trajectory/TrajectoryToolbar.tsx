/**
 * @name TrajectoryToolbar.tsx
 * @description 轨迹工具栏：时间线模式、折叠全部、搜索与刷新。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { RefreshCw, Rows3, Search, Timer, Wrench } from 'lucide-react'
import type { ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@pages/sessions/components/trajectory/TrajectoryToolbar.module.css'

/**
 * 轨迹工具栏：时间线模式、折叠全部、搜索与刷新。
 *
 * @param props.actualDuration 时间线是否按真实耗时展示
 * @param props.onActualDurationChange 切换时间线模式
 * @param props.turnsCollapsed 是否已折叠全部轮次
 * @param props.onToggleTurns 折叠或展开全部轮次
 * @param props.toolsCollapsed 是否已折叠全部工具调用
 * @param props.onToggleTools 折叠或展开工具调用
 * @param props.query 搜索词
 * @param props.onQueryChange 更新搜索词
 * @param props.refreshing 是否正在刷新事件
 * @param props.onRefresh 手动刷新
 * @returns 轨迹工具栏
 */
export function TrajectoryToolbar(props: {
  actualDuration: boolean
  onActualDurationChange: (value: boolean) => void
  turnsCollapsed: boolean
  onToggleTurns: () => void
  toolsCollapsed: boolean
  onToggleTools: () => void
  query: string
  onQueryChange: (value: string) => void
  refreshing: boolean
  onRefresh: () => void
}): ReactElement {
  return (
    <div className={`wgt-TrajectoryToolbar ${styles.root}`} role="toolbar" aria-label="轨迹工具">
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={props.actualDuration}
          title={props.actualDuration ? '按操作顺序等宽展示' : '按真实耗时展示'}
          onClick={() => props.onActualDurationChange(!props.actualDuration)}
        >
          <Timer />
          时长
        </button>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={props.turnsCollapsed}
          title={props.turnsCollapsed ? '展开全部轮次' : '折叠全部轮次'}
          onClick={props.onToggleTurns}
        >
          <Rows3 />
          轮次
        </button>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={props.toolsCollapsed}
          title={props.toolsCollapsed ? '展开全部工具调用' : '折叠全部工具调用'}
          onClick={props.onToggleTools}
        >
          <Wrench />
          调用
        </button>
        <button
          type="button"
          className={styles.toggle}
          aria-label="刷新轨迹"
          title="刷新轨迹"
          onClick={props.onRefresh}
        >
          <RefreshCw className={cx(props.refreshing && styles.spinning)} />
        </button>
      </div>

      <label className={styles.search}>
        <Search className={styles.searchIcon} />
        <input
          type="search"
          className={styles.searchInput}
          placeholder="搜索轨迹"
          aria-label="搜索轨迹"
          value={props.query}
          onChange={(event) => props.onQueryChange(event.currentTarget.value)}
        />
      </label>
    </div>
  )
}
