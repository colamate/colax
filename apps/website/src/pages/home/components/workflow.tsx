/**
 * @name Workflow.tsx
 * @description 开始使用区：四步上手路径，左侧说明 + 右侧编号清单。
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
          <p className={styles.kicker}>开始使用</p>
          <h2 className={styles.title} id="workflow-title">
            四步开始用起来。
          </h2>
          <p className={styles.lead}>
            不需要先学习一套复杂的提示词体系。选好数据和模型，从第一件真实任务开始。
          </p>
        </div>

        <ol className={styles.steps} data-testid="workflow-steps">
          {WORKFLOW.map((step) => (
            <li key={step.step} className={styles.step}>
              <span className={styles.number}>{step.step}</span>
              <div className={styles.stepBody}>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
