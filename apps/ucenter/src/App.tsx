/**
 * @name App.tsx
 * @description 用户中心根组件：按路径分发页面并维护共享登录态与跨页提示。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'

import { AuthPage } from '@pages/auth/AuthPage'
import { OAuthCallbackPage } from '@pages/oauth-callback/OAuthCallbackPage'
import { ProfilePage } from '@pages/profile/ProfilePage'
import { VerifyEmailPage } from '@pages/verify-email/VerifyEmailPage'
import { clearAuth, logout, readAuth, type AuthSession } from '@widget/api/api'
import { navigate, usePathname } from '@widget/lib/router'
import { PageContainer, TopNav } from '@widget/ui/Layout'

/**
 * 根据当前路径与登录态渲染对应页面。
 *
 * @returns 应用根节点
 */
export function App() {
  const pathname = usePathname()
  const [session, setSession] = useState<AuthSession | undefined>(() => readAuth())
  const [banner, setBanner] = useState<string | undefined>()

  const handleAuthenticated = useCallback((next: AuthSession) => {
    setSession(next)
  }, [])

  const handleNotice = useCallback((message: string) => {
    setBanner(message)
  }, [])

  const handleLogout = useCallback(async () => {
    const current = readAuth()
    if (current !== undefined) {
      try {
        await logout(current.refreshToken)
      } catch {
        // 远端撤销失败也要清理本地登录态。
      }
    }
    clearAuth()
    setSession(undefined)
    setBanner(undefined)
    navigate('/', true)
  }, [])

  useEffect(() => {
    if (pathname === '/' && session !== undefined) navigate('/profile', true)
  }, [pathname, session])

  const renderPage = () => {
    if (pathname === '/verify-email') {
      return <VerifyEmailPage onAuthenticated={handleAuthenticated} />
    }
    if (pathname === '/auth/callback') {
      return <OAuthCallbackPage onAuthenticated={handleAuthenticated} onNotice={handleNotice} />
    }
    if (pathname === '/profile' || pathname === '/profile/') {
      if (session === undefined) {
        return <AuthPage onAuthenticated={handleAuthenticated} redirect="/profile" />
      }
      return <ProfilePage onUnauthenticated={() => setSession(undefined)} banner={banner} />
    }
    return (
      <AuthPage
        onAuthenticated={handleAuthenticated}
        redirect={new URLSearchParams(window.location.search).get('redirect') ?? '/profile'}
      />
    )
  }

  const narrow = pathname !== '/profile' && pathname !== '/profile/'

  return (
    <>
      <TopNav authenticated={session !== undefined} onLogout={() => void handleLogout()} />
      <PageContainer narrow={narrow}>{renderPage()}</PageContainer>
    </>
  )
}
