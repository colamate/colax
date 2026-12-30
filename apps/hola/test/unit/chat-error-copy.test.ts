/**
 * @name chat-error-copy.test.ts
 * @description 自动化测试：describe 错误文案
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * v0.21.2 · AC-03 错误中文化 / P0-1 原始英文错误
 *
 * 页面所有错误都走 `describe()`；服务端 SSE 的 error 帧也应以字符串或
 * `{ type: 'error', message }` 形式交给它。修复前它原样透出英文，把
 * llm-deepseek / DEEPSEEK_API_KEY / provider route 暴露给用户。
 */
import { describe, expect, it } from 'vitest'

import { ApiError } from '@widget/api/lib/http'
import { describe as describeError } from '@widget/lib/describe-error'

const INTERNAL_TOKENS = [
  'DEEPSEEK_API_KEY',
  'llm-deepseek',
  'deepseek-official',
  'provider route',
  'OPENBOT_CHAT_',
  'ECONNRESET',
  'Invalid or expired access token',
]

function assertFriendly(text: string) {
  expect(text, `错误文案必须是中文：${text}`).toMatch(/[\u4e00-\u9fa5]/)
  for (const token of INTERNAL_TOKENS) {
    expect(text, `不应把内部词「${token}」展示给用户`).not.toContain(token)
  }
}

const NO_KEY =
  'llm-deepseek: no API key for provider route "deepseek-official"; store DEEPSEEK_API_KEY in the environment'

describe('describe 错误文案', () => {
  it('无 API key 的英文底层错误映射为中文可行动提示', () => {
    const text = describeError(new Error(NO_KEY))
    assertFriendly(text)
    expect(text, '应引导用户去配置模型/密钥').toMatch(/配置|密钥/)
  })

  it('SSE error 帧的纯字符串也走同一套映射，而不是「操作失败」兜底', () => {
    const text = describeError(NO_KEY)
    assertFriendly(text)
    expect(text, '纯字符串的底层错误也要给出配置/模型类可行动提示').toMatch(/配置|模型|密钥/)
  })

  it('SSE error 帧对象同样映射，并优先使用错误码', () => {
    const text = describeError({ type: 'error', code: 'CHAT_MODEL_UNCONFIGURED', message: NO_KEY })
    assertFriendly(text)
    expect(text, '结构化错误码应得到配置引导').toMatch(/配置|模型/)
  })

  it('provider route 不存在时提示检查模型/供应商配置', () => {
    const text = describeError(new Error('provider route "colax-user" not found in profile'))
    assertFriendly(text)
    expect(text).toMatch(/模型|供应商/)
  })

  it('401 提示重新登录，而不是原样英文 token 文案', () => {
    const text = describeError(new ApiError('UNAUTHORIZED', 'Invalid or expired access token', 401))
    assertFriendly(text)
    expect(text, '401 应提示登录已失效/重新登录').toMatch(/登录/)
  })

  it('403 提示无权限或密钥无效，而不是英文原文', () => {
    const text = describeError(new ApiError('FORBIDDEN', 'Forbidden', 403))
    assertFriendly(text)
    expect(text).toMatch(/权限|密钥|配置/)
  })

  it('未知错误走中文兜底，不把技术细节抛给用户', () => {
    const text = describeError(new Error('ECONNRESET'))
    assertFriendly(text)
  })

  it('已经是中文的业务错误保持原样，避免二次包装', () => {
    const original = '会话目录不存在：/tmp/not-here'
    expect(describeError(new Error(original))).toBe(original)
  })

  it('按错误码优先映射注册/登录业务错误，不被 401/403 状态码覆盖', () => {
    expect(
      describeError(new ApiError('EMAIL_TAKEN', 'Email is already registered', 409)),
    ).toContain('已注册')
    expect(
      describeError(new ApiError('INVALID_CREDENTIALS', 'Invalid email or password', 401)),
    ).toMatch(/密码|邮箱/)
    expect(describeError(new ApiError('ACCOUNT_DISABLED', 'Account is disabled', 403))).toContain(
      '禁用',
    )
    expect(
      describeError(new ApiError('INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token', 401)),
    ).toMatch(/登录/)
  })

  it('非 JSON 的 HTTP 503 给出可读的服务不可用文案', () => {
    const text = describeError(new ApiError('HTTP_ERROR', '请求失败（HTTP 503）', 503))
    assertFriendly(text)
    expect(text).toMatch(/服务暂时不可用|稍后重试/)
  })

  it('云端目录越界与能力降级错误给出中文指引', () => {
    const outside = describeError(
      new ApiError('WORKSPACE_PATH_OUTSIDE_PERSONAL', '只能访问个人目录内的目录', 403),
    )
    assertFriendly(outside)
    expect(outside).toContain('个人目录')

    const unsupported = describeError(
      new ApiError('WORKSPACE_CLOUD_UNSUPPORTED', '云端不可用', 400),
    )
    assertFriendly(unsupported)
    expect(unsupported).toMatch(/云端|桌面端|本地模式/)
  })
})
