/**
 * @name App.tsx
 * @description Hola Hub 根组件：按路径分发页面并维护用户/管理员两套隔离身份。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'

import { AssetDetailPage } from '@pages/asset/AssetDetailPage'
import { AssetFormPage } from '@pages/asset-form/AssetFormPage'
import { CatalogPage } from '@pages/catalog/CatalogPage'
import { MePage } from '@pages/me/MePage'
import { RequirementDetailPage } from '@pages/requirement-detail/RequirementDetailPage'
import { RequirementsPage } from '@pages/requirements/RequirementsPage'
import { ReviewsPage } from '@pages/reviews/ReviewsPage'
import {
  clearManagerSession,
  readManagerSession,
  readUserSession,
  writeManagerSession,
  type ManagerSession,
  type UserSession,
} from '@widget/api/api'
import { navigate, parseRoute, redirectToUserLogin, useRoute } from '@widget/lib/router'
import { Notice } from '@widget/ui/Notice'
import { PageContainer, TopNav } from '@widget/ui/Layout'
import page from '@widget/ui/Page.module.css'
import { EmptyState } from '@widget/ui/StateView'

const USER_ONLY_PREFIXES = ['/me']

/**
 * 根据当前路径与身份渲染对应 Hub 页面。
 *
 * @returns 应用根节点
 */
export function App() {
  const { pathname, search } = useRoute()
  const [user, setUser] = useState<UserSession | undefined>(() => readUserSession())
  const [manager, setManager] = useState<ManagerSession | undefined>(() => readManagerSession())

  useEffect(() => {
    setUser(readUserSession())
    setManager(readManagerSession())
  }, [pathname, search])

  const handleManagerAuthenticated = useCallback((session: ManagerSession) => {
    writeManagerSession(session)
    setManager(session)
  }, [])

  const handleManagerLogout = useCallback(() => {
    clearManagerSession()
    setManager(undefined)
    navigate('/reviews', true)
  }, [])

  const needsUser = USER_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
  if (needsUser && user === undefined) {
    redirectToUserLogin(pathname + search)
    return (
      <>
        <TopNav user={user} manager={manager} onManagerLogout={handleManagerLogout} />
        <PageContainer>
          <Notice tone="warn">请先登录 Hola 账号，正在前往用户中心…</Notice>
        </PageContainer>
      </>
    )
  }

  const route = parseRoute(pathname)
  const renderPage = () => {
    switch (route.name) {
      case 'catalog':
        return <CatalogPage user={user} />
      case 'asset':
        return <AssetDetailPage id={route.id} user={user} manager={manager} />
      case 'me':
        return <MePage user={user} />
      case 'asset-new':
        return <AssetFormPage />
      case 'asset-edit':
        return <AssetFormPage id={route.id} />
      case 'reviews':
        return (
          <ReviewsPage
            manager={manager}
            assetId={route.assetId}
            onManagerAuthenticated={handleManagerAuthenticated}
          />
        )
      case 'requirement':
        return <RequirementDetailPage id={route.id} user={user} manager={manager} />
      case 'requirements':
        return <RequirementsPage user={user} />
      case 'not-found':
        return (
          <EmptyState
            title="页面不存在"
            description="请返回资源目录继续浏览已发布的 Hola 资源。"
            actionLabel="返回资源目录"
            onAction={() => navigate('/')}
          />
        )
    }
  }

  return (
    <>
      <TopNav user={user} manager={manager} onManagerLogout={handleManagerLogout} />
      <PageContainer>
        <div className={page.titleRow}>{renderPage()}</div>
      </PageContainer>
    </>
  )
}
