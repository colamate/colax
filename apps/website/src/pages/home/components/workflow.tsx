/**
 * @name Workflow.tsx
 * @description 使用流程区：四步了解从登录到开始协作的路径。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { WORKFLOW } from '@common/config/site-content'
import styles from '@pages/home/components/workflow.module.css'

export function Workflow(): ReactElement {
  return (
    <section className={styles.section} id="workflow" aria-labelledby="workflow-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>使用流程</span>
          <h2 className={styles.title} id="workflow-title">
            四步进入你的 AI 工作台。
          </h2>
        </div>

        <ol className={styles.steps} data-testid="workflow-steps">
          {WORKFLOW.map((step) => (
            <li key={step.step} className={styles.step}>
              <span className={styles.number}>{step.step}</span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
