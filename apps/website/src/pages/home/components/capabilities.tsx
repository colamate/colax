/**
 * @name Capabilities.tsx
 * @description 核心能力区：六项 Hola 能力的卡片网格。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  Clock,
  FolderOpen,
  GitBranch,
  MessageSquare,
  Puzzle,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import type { ReactElement } from 'react'

import { CAPABILITIES, type CapabilityIcon } from '@common/config/site-content'
import styles from '@pages/home/components/capabilities.module.css'

const ICONS: Record<CapabilityIcon, LucideIcon> = {
  chat: MessageSquare,
  workspace: FolderOpen,
  extensions: Puzzle,
  automation: Clock,
  session: GitBranch,
  safety: ShieldCheck,
}

export function Capabilities(): ReactElement {
  return (
    <section className={styles.section} id="capabilities" aria-labelledby="capabilities-title">
      <div className={styles.head}>
        <span className={styles.eyebrow}>核心能力</span>
        <h2 className={styles.title} id="capabilities-title">
          从一次对话，到完整的工作流。
        </h2>
        <p className={styles.lead}>
          Hola 把模型、文件、工具与会话组织在同一个工作台里，减少在多个窗口之间来回切换的成本。
        </p>
      </div>

      <div className={styles.grid} data-testid="capability-grid">
        {CAPABILITIES.map((capability) => {
          const Icon = ICONS[capability.icon]
          return (
            <article key={capability.title} className={styles.card}>
              <div className={styles.cardHead}>
                <span className={styles.iconWrap}>
                  <Icon className={styles.icon} aria-hidden />
                </span>
                <span className={styles.tag}>{capability.tag}</span>
              </div>
              <h3 className={styles.cardTitle}>{capability.title}</h3>
              <p className={styles.cardText}>{capability.description}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
