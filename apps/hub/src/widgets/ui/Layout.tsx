/**
 * @name Layout.tsx
 * @description Hub 全站顶栏与页面容器：一级导航、身份标识、明暗切换与页脚。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import {
  LayoutGrid,
  ListChecks,
  LogIn,
  LogOut,
  Moon,
  Package,
  ShieldCheck,
  Sun,
} from 'lucide-react'

import { THEME_STORAGE_KEY, ucenterLoginUrl, ucenterProfileUrl } from '@common/config/session'
import { navigate, useRoute } from '../lib/router'
import type { ManagerSession, UserSession } from '../api/api'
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

function navigateTo(href: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    navigate(href)
  }
}

export interface TopNavProps {
  /** 从 `colax.auth.v1` 读取的用户登录态。 */
  user?: UserSession
  /** 从独立存储读取的管理员会话。 */
  manager?: ManagerSession
  /** 管理员退出回调。 */
  onManagerLogout: () => void
}

/**
 * 渲染响应式顶栏；明暗偏好写入 `<html data-hub-theme>`。
 *
 * @param props 用户/管理员身份与退出回调
 * @returns 顶栏元素
 */
export function TopNav({ user, manager, onManagerLogout }: TopNavProps) {
  const [theme, setTheme] = useState<Theme | undefined>(initialTheme)
  const { pathname } = useRoute()

  useEffect(() => {
    const root = document.documentElement
    if (theme === undefined) root.removeAttribute('data-hub-theme')
    else root.setAttribute('data-hub-theme', theme)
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

  const navItems = [
    {
      href: '/',
      label: '资源目录',
      icon: LayoutGrid,
      active: pathname === '/' || pathname.startsWith('/assets/'),
    },
    { href: '/me', label: '我的发布', icon: Package, active: pathname.startsWith('/me') },
    {
      href: '/reviews',
      label: '审核台',
      icon: ShieldCheck,
      active: pathname.startsWith('/reviews'),
    },
    {
      href: '/requirements',
      label: '需求看板',
      icon: ListChecks,
      active: pathname.startsWith('/requirements'),
    },
  ]

  return (
    <header className={styles.nav}>
      <div className={styles.navInner}>
        <a href="/" className={styles.brand} onClick={navigateTo('/')}>
          <span className={styles.brandMark} aria-hidden="true">
            H
          </span>
          <span>Hola Hub</span>
        </a>
        <div className={styles.navBar}>
          <nav className={styles.links} aria-label="Hub 主导航">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <span className={styles.linkItem} key={item.href}>
                  <a
                    href={item.href}
                    className={[styles.navLink, item.active ? styles.active : ''].join(' ')}
                    aria-current={item.active ? 'page' : undefined}
                    onClick={navigateTo(item.href)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{item.label}</span>
                  </a>
                </span>
              )
            })}
          </nav>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'}
              title={theme === 'dark' ? '浅色主题' : '深色主题'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className={styles.account}>
              {manager !== undefined && <span className={styles.badge}>管理员</span>}
              {user !== undefined && <span className={styles.badge}>{user.email}</span>}
              {manager !== undefined ? (
                <button type="button" className={styles.navAction} onClick={onManagerLogout}>
                  <LogOut size={16} aria-hidden="true" />
                  <span>退出管理</span>
                </button>
              ) : user === undefined ? (
                <button
                  type="button"
                  className={styles.navAction}
                  onClick={() => window.location.assign(ucenterLoginUrl(pathname))}
                >
                  <LogIn size={16} aria-hidden="true" />
                  <span>登录</span>
                </button>
              ) : (
                <a
                  className={styles.navAction}
                  href={ucenterProfileUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  个人中心
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}

export interface PageContainerProps {
  /** 页面主体内容。 */
  children: ReactNode
}

/**
 * 渲染页面容器与统一页脚。
 *
 * @param props 页面内容
 * @returns 页面布局元素
 */
export function PageContainer({ children }: PageContainerProps) {
  return (
    <div className={styles.page}>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <span>© colajs.com · Hola Hub</span>
        <div className={styles.footerLinks}>
          <a href="https://hola.colamuse.com" target="_blank" rel="noopener noreferrer">
            Hola
          </a>
          <a href="https://ucenter.colamuse.com" target="_blank" rel="noopener noreferrer">
            用户中心
          </a>
          <a href="https://colamuse.com" target="_blank" rel="noopener noreferrer">
            官网
          </a>
        </div>
      </footer>
    </div>
  )
}
