/**
 * @name SceneSwitcher.tsx
 * @description 四场景分段切换器与「从模版开始」入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'
import {
  BookOpen,
  BriefcaseBusiness,
  Code2,
  LayoutTemplate,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'

import { SCENES, type SceneId } from '@pages/sessions/lib/scene'
import styles from '@pages/sessions/components/SceneSwitcher.module.css'

/** 场景图标：与场景语义一一对应，避免用颜色单独区分选中态。 */
const SCENE_ICONS: Record<SceneId, LucideIcon> = {
  dev: Code2,
  work: BriefcaseBusiness,
  study: BookOpen,
  fun: Sparkles,
}

/** 四场景切换器属性。 */
export interface SceneSwitcherProps {
  scene: SceneId
  onSceneChange: (scene: SceneId) => void
  onOpenTemplates: () => void
}

/**
 * 侧栏四场景分段控件：紧凑、键盘可达，附「从模版开始」入口。
 * 场景只是工作视角，不切换会话归属，因此切换不会丢失已有会话与草稿。
 */
export function SceneSwitcher(props: SceneSwitcherProps): ReactElement {
  return (
    <div className={styles.wrap} data-testid="scene-switcher">
      <div className={styles.segment} role="group" aria-label="工作台场景">
        {SCENES.map((item) => {
          const Icon = SCENE_ICONS[item.id]
          const active = props.scene === item.id
          return (
            <button
              key={item.id}
              type="button"
              className={styles.scene}
              data-scene={item.id}
              data-active={active ? 'true' : 'false'}
              aria-label={`${item.label}场景`}
              aria-pressed={active}
              title={`${item.label} · ${item.description}`}
              data-testid={`scene-button-${item.id}`}
              onClick={() => props.onSceneChange(item.id)}
            >
              <Icon className={styles.sceneIcon} aria-hidden="true" />
              <span className={styles.sceneLabel}>{item.label}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        className={styles.templateButton}
        data-testid="open-template-dialog"
        onClick={props.onOpenTemplates}
      >
        <LayoutTemplate aria-hidden="true" />
        <span>从模版开始</span>
      </button>
    </div>
  )
}
