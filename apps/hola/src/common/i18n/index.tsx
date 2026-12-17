/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { createContext, useContext, type ReactElement, type ReactNode } from 'react'

import { translate, type Locale, type MessageKey } from './messages'

const LocaleContext = createContext<Locale>('zh')

/** 向组件树提供当前语言，默认中文。 */
export function I18nProvider(props: { locale: Locale; children: ReactNode }): ReactElement {
  return <LocaleContext.Provider value={props.locale}>{props.children}</LocaleContext.Provider>
}

/**
 * 读取当前语言与翻译函数。
 *
 * @returns `locale` 与 `t` 翻译函数
 */
export function useI18n(): {
  locale: Locale
  t: (key: MessageKey, params?: Record<string, string | number>) => string
} {
  const locale = useContext(LocaleContext)
  return {
    locale,
    t: (key, params) => translate(locale, key, params),
  }
}
