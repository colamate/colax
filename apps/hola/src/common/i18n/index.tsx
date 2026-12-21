/**
 * @name index.tsx
 * @description 向组件树提供当前语言，默认中文。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createContext, useContext, type ReactElement, type ReactNode } from 'react'

import { translate, type Locale, type MessageKey } from '@common/i18n/messages'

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
