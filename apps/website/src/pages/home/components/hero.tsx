/**
 * @name Hero.tsx
 * @description 官网首屏：产品主张、真实工作台示意与关键事实。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowDown, ArrowRight } from 'lucide-react'
import type { ReactElement } from 'react'

import { HERO, HERO_FACTS } from '@common/config/site-content'
import { HeroWorkbench } from '@pages/home/components/hero-workbench'
import styles from '@pages/home/components/hero.module.css'

export function Hero(): ReactElement {
  return (
    <section className={styles.hero} id="top" aria-labelledby="hero-title">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <p className={styles.kicker}>
            <span className={styles.kickerDot} aria-hidden />
            {HERO.eyebrow}
          </p>

          <h1 className={styles.title} id="hero-title">
            {HERO.titleLines.map((line, index) => (
              <span
                key={line}
                className={styles.titleLine}
                style={{ animationDelay: `${120 + index * 90}ms` }}
              >
                {line}
              </span>
            ))}
          </h1>

          <p className={styles.lead}>{HERO.lead}</p>

          <div className={styles.actions}>
            <a className={styles.primary} href={HERO.primaryAction.href}>
              {HERO.primaryAction.label}
              <ArrowDown className={styles.buttonIcon} aria-hidden />
            </a>
            <a className={styles.secondary} href={HERO.secondaryAction.href}>
              {HERO.secondaryAction.label}
              <ArrowRight className={styles.buttonIcon} aria-hidden />
            </a>
          </div>

          <dl className={styles.facts}>
            {HERO_FACTS.map((fact) => (
              <div key={fact.label} className={styles.fact}>
                <dt className={styles.factLabel}>{fact.label}</dt>
                <dd className={styles.factDetail}>{fact.detail}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className={styles.visual}>
          <HeroWorkbench />
        </div>
      </div>
    </section>
  )
}
