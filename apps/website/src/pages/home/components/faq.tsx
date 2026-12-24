/**
 * @name Faq.tsx
 * @description 常见问题区：存储模式、云端账号、运行时与扩展说明。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ChevronDown } from 'lucide-react'
import type { ReactElement } from 'react'

import { FAQS } from '@common/config/site-content'
import styles from '@pages/home/components/faq.module.css'

export function Faq(): ReactElement {
  return (
    <section className={styles.section} id="faq" aria-labelledby="faq-title">
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>常见问题</span>
          <h2 className={styles.title} id="faq-title">
            关于 Hola 的几个关键问题。
          </h2>
        </div>

        <div className={styles.list} data-testid="faq-list">
          {FAQS.map((item) => (
            <details key={item.question} className={styles.item}>
              <summary className={styles.question}>
                <span>{item.question}</span>
                <ChevronDown className={styles.chevron} aria-hidden />
              </summary>
              <p className={styles.answer}>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
