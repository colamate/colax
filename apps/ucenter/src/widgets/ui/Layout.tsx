/**
 * @name Layout.tsx
 * @description 全站顶栏与页面容器：品牌、Hola/官网入口、明暗切换与退出登录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'

import { THEME_STORAGE_KEY } from '@common/config/session'

import { navigate } from '../lib/router'
import styles from './Layout.module.css'

type Theme = 'light' | 'dark'

function initialTheme(): Theme | undefined {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // 存储不可用时跟随系统偏好。
  }
  return undefined
}

export interface TopNavProps {
  /** 是否已登录，决定右侧展示个人中心或登录。 */
  authenticated: boolean
  /** 已登录用户的显示名。 */
  displayName?: string
  /** 退出登录回调；由根组件负责撤销令牌与清理 Cookie。 */
  onLogout?: () => void
}

/**
 * 渲染响应式顶栏；明暗偏好写入 <html data-ucenter-theme>。
 *
 * @param props 登录状态与退出回调
 * @returns 顶栏元素
 */
export function TopNav({ authenticated, displayName, onLogout }: TopNavProps) {
  const [theme, setTheme] = useState<Theme | undefined>(initialTheme)

  useEffect(() => {
    const root = document.documentElement
    if (theme === undefined) root.removeAttribute('data-ucenter-theme')
    else root.setAttribute('data-ucenter-theme', theme)
  }, [theme])

  const toggleTheme = () => {
    const current =
      theme ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    const next: Theme = current === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // 存储不可用时只在本次会话生效。
    }
  }

  return (
    <header className={styles.nav}>
      <div className={styles.navInner}>
        <button
          type="button"
          className={styles.brand}
          onClick={() => navigate(authenticated ? '/profile' : '/')}
        >
          <span className={styles.brandMark} aria-hidden="true">
            H
          </span>
          <span>Hola 用户中心</span>
        </button>
        <nav className={styles.links} aria-label="主导航">
          <a href="https://hola.colamuse.com" target="_blank" rel="noopener noreferrer">
            Hola
          </a>
          <a href="https://hub.colamuse.com" target="_blank" rel="noopener noreferrer">
            Hub
          </a>
          <a href="https://colamuse.com" target="_blank" rel="noopener noreferrer">
            官网
          </a>
          <button
            type="button"
            className={styles.iconButton}
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'}
            title={theme === 'dark' ? '浅色主题' : '深色主题'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {authenticated ? (
            <div className={styles.account}>
              {displayName === undefined ? null : (
                <span className={styles.displayName}>{displayName}</span>
              )}
              <button type="button" className={styles.navAction} onClick={onLogout}>
                <LogOut size={16} aria-hidden="true" />
                <span>退出登录</span>
              </button>
            </div>
          ) : (
            <button type="button" className={styles.navAction} onClick={() => navigate('/')}>
              登录
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}

export interface PageContainerProps {
  /** 页面主体内容。 */
  children: ReactNode
  /** 是否使用窄幅居中（登录/验证页）。 */
  narrow?: boolean
}

/**
 * 渲染页面容器与统一页脚。
 *
 * @param props 内容与宽度模式
 * @returns 页面布局元素
 */
export function PageContainer({ children, narrow = false }: PageContainerProps) {
  return (
    <div className={styles.page}>
      <main className={narrow ? `${styles.main} ${styles.narrow}` : styles.main}>{children}</main>
      <footer className={styles.footer}>
        <span>© colajs.com</span>
        <span>账号服务由 Colax 提供</span>
      </footer>
    </div>
  )
}
