/**
 * @name Scenarios.tsx
 * @description 真实场景区：三个可切换的用户场景与对应工作过程示意。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowRight } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactElement } from 'react'

import { SCENARIOS } from '@common/config/site-content'
import styles from '@pages/home/components/scenarios.module.css'

export function Scenarios(): ReactElement {
  const [activeId, setActiveId] = useState<(typeof SCENARIOS)[number]['id']>('debug')
  const active = SCENARIOS.find((item) => item.id === activeId) ?? SCENARIOS[0]!

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const current = SCENARIOS.findIndex((item) => item.id === activeId)
    const offset = event.key === 'ArrowRight' ? 1 : -1
    const next = SCENARIOS[(current + offset + SCENARIOS.length) % SCENARIOS.length]
    if (next === undefined) return
    setActiveId(next.id)
    document.getElementById(`scenario-tab-${next.id}`)?.focus()
  }

  return (
    <section className={styles.section} id="scenarios" aria-labelledby="scenarios-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <p className={styles.kicker}>真实场景</p>
          <h2 className={styles.title} id="scenarios-title">
            不聊概念，看它把事做完。
          </h2>
          <p className={styles.lead}>
            从排障、整理资料到周期任务，Hola
            把「说清楚要什么」和「在工作区里做完」放在同一段会话里。
          </p>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="真实场景">
          {SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              id={`scenario-tab-${scenario.id}`}
              type="button"
              role="tab"
              aria-selected={scenario.id === active.id}
              aria-controls={`scenario-panel-${scenario.id}`}
              className={styles.tab}
              data-active={scenario.id === active.id ? 'true' : 'false'}
              tabIndex={scenario.id === active.id ? 0 : -1}
              onClick={() => setActiveId(scenario.id)}
              onKeyDown={onTabKeyDown}
            >
              <span className={styles.tabLabel}>{scenario.label}</span>
              <span className={styles.tabHint}>{scenario.title}</span>
            </button>
          ))}
        </div>

        <div
          key={active.id}
          id={`scenario-panel-${active.id}`}
          role="tabpanel"
          aria-labelledby={`scenario-tab-${active.id}`}
          className={styles.panel}
          data-testid="scenario-panel"
          data-scenario={active.id}
        >
          <div className={styles.story}>
            <span className={styles.sceneLabel}>{active.label}</span>
            <h3 className={styles.sceneTitle}>{active.title}</h3>
            <blockquote className={styles.prompt}>
              <span className={styles.promptMark} aria-hidden>
                “
              </span>
              {active.prompt}
            </blockquote>
            <p className={styles.context}>{active.context}</p>

            <dl className={styles.contrast}>
              <div className={styles.contrastRow}>
                <dt className={styles.contrastLabel}>以前</dt>
                <dd className={styles.contrastBefore}>{active.before}</dd>
              </div>
              <div className={styles.contrastRow}>
                <dt className={styles.contrastLabel} data-tone="now">
                  现在
                </dt>
                <dd className={styles.contrastNow}>{active.now}</dd>
              </div>
            </dl>

            <div className={styles.outcome}>
              <span className={styles.outcomeLabel}>{active.outcomeTitle}</span>
              <ul className={styles.outcomeList}>
                {active.outcomes.map((item) => (
                  <li key={item} className={styles.outcomeItem}>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className={styles.session}>
            <div className={styles.sessionBar}>
              <span className={styles.sessionTitle}>会话 · {active.label}</span>
              <span className={styles.sessionMeta}>过程与结果都留在会话里</span>
            </div>

            <ol className={styles.steps}>
              {active.steps.map((step, index) => (
                <li
                  key={step.tool}
                  className={styles.step}
                  style={{ animationDelay: `${80 + index * 80}ms` }}
                >
                  <span className={styles.stepNumber}>{String(index + 1).padStart(2, '0')}</span>
                  <div className={styles.stepBody}>
                    <span className={styles.stepTool}>{step.tool}</span>
                    <h4 className={styles.stepTitle}>{step.title}</h4>
                    <p className={styles.stepDetail}>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className={styles.sessionFoot}>
              <span>输入、工具调用、审批与交付文件按顺序落库</span>
              <ArrowRight className={styles.sessionArrow} aria-hidden />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
