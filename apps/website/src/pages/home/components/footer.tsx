/**
 * @name Footer.tsx
 * @description 官网页脚：品牌说明、区块链接、版本与版权。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { FOOTER_NOTE, SITE, SITE_NAME } from '@common/config/site-content'
import styles from '@pages/home/components/footer.module.css'

export function Footer(props: { version: string }): ReactElement {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brandBlock}>
          <a className={styles.brand} href="#top">
            <span className={styles.mark} aria-hidden>
              H
            </span>
            <span className={styles.brandName}>{SITE_NAME}</span>
          </a>
          <p className={styles.note}>{FOOTER_NOTE}</p>
        </div>

        <nav className={styles.nav} aria-label="页脚导航">
          {SITE.nav.map((item) => (
            <a key={item.id} className={styles.link} href={`#${item.id}`}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className={styles.meta}>
          <span>v{props.version}</span>
          <a
            className={styles.link}
            href={SITE.githubUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            GitHub 仓库
          </a>
          <a className={styles.link} href={SITE.hubUrl} target="_blank" rel="noreferrer noopener">
            Hub 应用
          </a>
          <a
            className={styles.link}
            href={SITE.releasesUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            全部下载
          </a>
          <span>© {new Date().getFullYear()} Colax</span>
        </div>
      </div>
    </footer>
  )
}
