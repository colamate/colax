/**
 * @name Modes.tsx
 * @description 桌面端双模式区：云版本（云端 MySQL）与本地版本（本地 SQLite）对比。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, Cloud, HardDrive } from 'lucide-react'
import type { ReactElement } from 'react'

import { STORAGE_MODES, STORAGE_MODE_NOTE } from '@common/config/site-content'
import styles from '@pages/home/components/modes.module.css'

export function Modes(): ReactElement {
  return (
    <section className={styles.section} id="modes" aria-labelledby="modes-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>桌面端双模式</span>
          <h2 className={styles.title} id="modes-title">
            数据放云端，还是留在本机？
          </h2>
          <p className={styles.lead}>
            Hola
            桌面端支持云版本与本地版本，两种模式使用同一套界面和云端账号；会话数据分别进入独立存储。
          </p>
        </div>

        <div className={styles.grid} data-testid="storage-modes">
          {STORAGE_MODES.map((mode) => {
            const Icon = mode.id === 'cloud' ? Cloud : HardDrive
            return (
              <article key={mode.id} className={styles.card} data-mode={mode.id}>
                <div className={styles.cardHead}>
                  <span className={styles.iconWrap}>
                    <Icon className={styles.icon} aria-hidden />
                  </span>
                  <span className={styles.badge}>{mode.eyebrow}</span>
                </div>
                <h3 className={styles.cardTitle}>{mode.title}</h3>
                <p className={styles.summary}>{mode.summary}</p>
                <ul className={styles.list}>
                  {mode.points.map((point) => (
                    <li key={point} className={styles.item}>
                      <Check className={styles.checkIcon} aria-hidden />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </article>
            )
          })}
        </div>

        <p className={styles.note} data-testid="storage-mode-note">
          {STORAGE_MODE_NOTE}
        </p>
      </div>
    </section>
  )
}
