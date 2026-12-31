/**
 * @name Header.tsx
 * @description 官网顶部导航：品牌、区块锚点与网页版入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowUpRight } from 'lucide-react'
import type { ReactElement } from 'react'

import { SITE, SITE_NAME } from '@common/config/site-content'
import styles from '@pages/home/components/header.module.css'

export function Header(): ReactElement {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <a className={styles.brand} href="#top" aria-label={`${SITE_NAME} 首页`}>
          <span className={styles.mark} aria-hidden>
            H
          </span>
          <span className={styles.brandName}>{SITE_NAME}</span>
        </a>

        <nav className={styles.nav} aria-label="页面导航">
          {SITE.nav.map((item) => (
            <a key={item.id} className={styles.link} href={`#${item.id}`}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className={styles.actions}>
          <a
            className={styles.link}
            href={SITE.hubUrl}
            target="_blank"
            rel="noreferrer noopener"
            aria-label="Hola Hub 官方验证应用"
            data-testid="header-hub-link"
          >
            Hub 应用
          </a>

          <a
            className={styles.github}
            href={SITE.githubUrl}
            target="_blank"
            rel="noreferrer noopener"
            aria-label="GitHub 仓库"
            data-testid="header-github-link"
          >
            <span>GitHub</span>
            <ArrowUpRight className={styles.ctaIcon} aria-hidden />
          </a>

          <a
            className={styles.cta}
            href={SITE.webUrl}
            target="_blank"
            rel="noreferrer noopener"
            data-testid="header-web-link"
          >
            <span>打开网页版</span>
            <ArrowUpRight className={styles.ctaIcon} aria-hidden />
          </a>
        </div>
      </div>
    </header>
  )
}
