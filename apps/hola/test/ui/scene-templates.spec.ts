/**
 * @name scene-templates.spec.ts
 * @description 自动化测试：四场景切换持久化与 Templates 一键起会话（全路由 mock，无需后端）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test, type Page, type Route } from '@playwright/test'

import { SCENE_STORAGE_KEY } from '@pages/sessions/lib/scene'

interface MockTemplate {
  id: string
  scene: 'dev' | 'work' | 'study' | 'fun'
  name: string
  description: string
  prompt: string
  variables: string[]
  recommendedModel: string | null
  assetRefs: string[]
  permissionPreset: string | null
  source: 'builtin' | 'user' | 'hub'
  enabled: boolean
}

const TEMPLATES: MockTemplate[] = [
  {
    id: 'tpl-dev-debug',
    scene: 'dev',
    name: '开发排障',
    description: '定位报错、分析日志并给出可验证的修复补丁与测试步骤',
    prompt: '请针对 {{目标}} 排查问题：先复现与缩小范围，再定位根因。线索：{{上下文}}',
    variables: ['目标', '上下文'],
    recommendedModel: null,
    assetRefs: [],
    permissionPreset: 'workspace-write',
    source: 'builtin',
    enabled: true,
  },
  {
    id: 'tpl-dev-routine',
    scene: 'dev',
    name: '例程自动化',
    description: '把重复的开发运维例程封装为可复用脚本与自动化任务',
    prompt: '请把 {{目标}} 固化为可重复执行的例程。',
    variables: ['目标'],
    recommendedModel: null,
    assetRefs: [],
    permissionPreset: 'workspace-write',
    source: 'builtin',
    enabled: true,
  },
  {
    id: 'tpl-dev-custom',
    scene: 'dev',
    name: '自定义排障',
    description: '用户自定义模版，应排在官方模版之后',
    prompt: '自定义 {{目标}}',
    variables: ['目标'],
    recommendedModel: null,
    assetRefs: [],
    permissionPreset: null,
    source: 'user',
    enabled: true,
  },
  {
    id: 'tpl-work-research',
    scene: 'work',
    name: '资料研究',
    description: '围绕主题检索资料、交叉核对来源并输出结构化纪要',
    prompt: '请围绕 {{主题}} 做资料研究，输出格式：{{交付物}}',
    variables: ['主题', '交付物'],
    recommendedModel: null,
    assetRefs: [],
    permissionPreset: 'read-only',
    source: 'builtin',
    enabled: true,
  },
  {
    id: 'tpl-study-plan',
    scene: 'study',
    name: '学习计划',
    description: '按目标与可用时间拆解学习路径',
    prompt: '请为 {{主题}} 制定 {{周期}} 的学习计划。',
    variables: ['主题', '周期'],
    recommendedModel: null,
    assetRefs: [],
    permissionPreset: 'read-only',
    source: 'builtin',
    enabled: true,
  },
  {
    id: 'tpl-fun-create',
    scene: 'fun',
    name: '娱乐创作',
    description: '构思故事、角色与分镜',
    prompt: '请以 {{风格}} 创作 {{主题}}。',
    variables: ['主题', '风格'],
    recommendedModel: null,
    assetRefs: [],
    permissionPreset: 'read-only',
    source: 'builtin',
    enabled: true,
  },
]

const CREATED_SESSION_ID = 'template-created-session-1'
const NOW = '2026-12-31T00:00:00.000Z'

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

function renderPrompt(prompt: string, variables: Record<string, string>): string {
  return prompt.replace(/\{\{([^{}]+)\}\}/g, (match, key: string) => variables[key.trim()] ?? match)
}

function sessionDetail(title: string) {
  return {
    id: CREATED_SESSION_ID,
    title,
    status: 'active',
    providerKind: null,
    model: null,
    reasoningEffort: null,
    contextWindow: null,
    maxOutput: null,
    projectId: null,
    workspaceDir: null,
    permissionPreset: 'workspace-write',
    createdAt: NOW,
    updatedAt: NOW,
    runtimeState: 'idle',
    agentIds: [],
    attachments: [],
  }
}

function mockProvider() {
  return {
    id: 'provider-mock-1',
    kind: 'custom' as const,
    label: 'Mock Provider',
    baseUrl: null,
    model: 'mock-model',
    contextWindow: null,
    maxOutput: null,
    reasoning: false,
    apiKeyEnv: null,
    vendorId: null,
    compat: null,
    models: [
      {
        id: 'mock-model',
        model: 'mock-model',
        position: 0,
        contextWindow: null,
        maxOutput: null,
        inputPrice: null,
        outputPrice: null,
        enabled: true,
        modalities: ['text' as const],
        reasoningEfforts: null,
      },
    ],
    priority: 1,
    isDefault: true,
    enabled: true,
    hasApiKey: true,
    createdAt: NOW,
    updatedAt: NOW,
  }
}

interface MockState {
  templateRequests: string[]
  startBodies: Record<string, string>[]
  chatBodies: string[]
  lastPrompt: string
  startError: boolean
}

/** 用 Cookie 注入登录态，并拦截全部业务 API，使用例完全脱离后端。 */
async function installMocks(page: Page, state: MockState): Promise<void> {
  await page.route('**/colax-api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace(/^\/colax-api/, '')

    if (path === '/me') {
      return json(route, 200, {
        user: {
          id: 'user-scene-1',
          email: 'scene@colax.test',
          displayName: '场景测试',
          status: 'active',
          createdAt: NOW,
        },
        roles: [],
        permissions: [],
        profile: {
          displayName: '场景测试',
          githubUrl: null,
          country: null,
          workExperience: [],
          education: [],
          bio: null,
        },
        oauth: [],
      })
    }
    if (path === '/sessions' && route.request().method() === 'GET') {
      return json(route, 200, { sessions: [] })
    }
    if (path === `/sessions/${CREATED_SESSION_ID}`) {
      return json(route, 200, { session: sessionDetail('开发排障') })
    }
    if (path === '/openbot/projects') return json(route, 200, { projects: [] })
    if (path === '/openbot/assets/agents') return json(route, 200, { agents: [] })
    if (path === '/openbot/providers') return json(route, 200, { providers: [mockProvider()] })
    if (path === '/openbot/chat/commands') return json(route, 200, { commands: [] })

    const messagesMatch = /^\/openbot\/chat\/sessions\/([^/]+)\/messages$/.exec(path)
    if (messagesMatch !== null) {
      if (route.request().method() === 'POST') {
        const body = JSON.parse(route.request().postData() ?? '{}') as { text?: string }
        state.chatBodies.push(body.text ?? '')
        return route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: 'data: {"type":"assistant","text":"已收到模版提示词"}\n\n',
        })
      }
      return json(route, 200, {
        messages:
          state.lastPrompt === ''
            ? []
            : [{ id: 1, role: 'user', text: state.lastPrompt, createdAt: NOW }],
        hasMore: false,
        nextCursor: null,
      })
    }
    const chatSubMatch = /^\/openbot\/chat\/sessions\/([^/]+)\/([^/]+)$/.exec(path)
    if (chatSubMatch !== null) {
      const suffix = chatSubMatch[2]
      if (suffix === 'feedback') return json(route, 200, { feedback: [] })
      if (suffix === 'jobs') return json(route, 200, { jobs: [] })
      if (suffix === 'subagents') return json(route, 200, { subagents: [] })
      if (suffix === 'approvals') return json(route, 200, { approvals: [] })
      if (suffix === 'questions') return json(route, 200, { questions: [] })
      if (suffix === 'live') return json(route, 200, { live: null })
    }
    if (path === '/hub/templates' && route.request().method() === 'GET') {
      const scene = url.searchParams.get('scene')
      state.templateRequests.push(scene ?? '')
      const items = TEMPLATES.filter((item) => scene === null || item.scene === scene)
      return json(route, 200, { items })
    }

    return json(route, 200, {})
  })

  await page.route('**/colax-api/hub/templates/*/start', async (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-2) ?? '')
    const template = TEMPLATES.find((item) => item.id === id)
    const body = JSON.parse(route.request().postData() ?? '{}') as {
      variables?: Record<string, string>
    }
    const variables = body.variables ?? {}
    state.startBodies.push(variables)
    if (state.startError) {
      return json(route, 400, {
        error: { code: 'HUB_TEMPLATE_START_FAILED', message: '模版启动失败，请稍后重试' },
      })
    }
    const prompt = template === undefined ? '' : renderPrompt(template.prompt, variables)
    state.lastPrompt = prompt
    return json(route, 200, {
      session: { id: CREATED_SESSION_ID, title: template?.name ?? '新会话' },
      prompt,
      installed: [],
    })
  })
}

test.describe('四场景工作台与 Templates', () => {
  test('场景切换持久化到 colax.hola.scene.v1 并在刷新后生效', async ({ page, context }) => {
    const state: MockState = {
      templateRequests: [],
      startBodies: [],
      chatBodies: [],
      lastPrompt: '',
      startError: false,
    }
    await context.addCookies([
      {
        name: 'colax.auth.v1',
        value: encodeURIComponent(
          JSON.stringify({
            email: 'scene@colax.test',
            userId: 'user-scene-1',
            accessToken: 'mock-token',
            refreshToken: 'mock-refresh',
          }),
        ),
        url: process.env.HOLA_URL ?? 'http://127.0.0.1:5175',
      },
    ])
    await installMocks(page, state)
    await page.goto('/')

    const switcher = page.getByTestId('scene-switcher')
    await expect(switcher).toBeVisible()
    await expect(page.getByTestId('scene-button-dev')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('scene-button-work').click()
    await expect(page.getByTestId('scene-button-work')).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), SCENE_STORAGE_KEY))
      .toBe('work')

    await page.reload()
    await expect(page.getByTestId('scene-button-work')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('scene-button-dev')).toHaveAttribute('aria-pressed', 'false')

    await page.getByTestId('open-template-dialog').click()
    await expect(page.getByTestId('scene-templates-dialog')).toBeVisible()
    await expect(page.getByTestId('template-item-tpl-work-research')).toBeVisible()
    expect(state.templateRequests).toContain('work')
  })

  test('官方模版优先、空变量阻止提交、启动后携带变量并自动发送提示词', async ({
    page,
    context,
  }) => {
    const state: MockState = {
      templateRequests: [],
      startBodies: [],
      chatBodies: [],
      lastPrompt: '',
      startError: false,
    }
    await context.addCookies([
      {
        name: 'colax.auth.v1',
        value: encodeURIComponent(
          JSON.stringify({
            email: 'scene@colax.test',
            userId: 'user-scene-1',
            accessToken: 'mock-token',
            refreshToken: 'mock-refresh',
          }),
        ),
        url: process.env.HOLA_URL ?? 'http://127.0.0.1:5175',
      },
    ])
    await installMocks(page, state)
    await page.goto('/')

    // 空态入口与侧栏入口都能打开同一弹窗。
    await page.getByTestId('open-template-dialog-empty').click()
    await expect(page.getByTestId('scene-templates-dialog')).toBeVisible()
    await expect(page.getByTestId('template-item-tpl-dev-debug')).toBeVisible()
    await expect(page.getByTestId('template-item-tpl-dev-debug')).toContainText('官方')
    const cards = page.locator('[data-testid^="template-item-"]')
    await expect(cards.first()).toHaveAttribute('data-testid', 'template-item-tpl-dev-debug')
    await expect(cards.nth(2)).toHaveAttribute('data-testid', 'template-item-tpl-dev-custom')

    await expect(page.getByTestId('template-submit')).toBeDisabled()
    await page.getByTestId('template-var-目标').fill('登录接口 500')
    await expect(page.getByTestId('template-submit')).toBeDisabled()
    await expect(page.getByTestId('template-var-上下文')).toHaveAttribute(
      'placeholder',
      '请输入上下文',
    )
    await page.getByTestId('template-var-上下文').fill('server.log 第 42 行')
    await expect(page.getByTestId('template-submit')).toBeEnabled()

    await page.getByTestId('template-submit').click()
    await expect(page.getByTestId('scene-templates-dialog')).toBeHidden()
    await expect.poll(() => state.startBodies.length).toBe(1)
    expect(state.startBodies[0]).toEqual({ 目标: '登录接口 500', 上下文: 'server.log 第 42 行' })

    const expectedPrompt =
      '请针对 登录接口 500 排查问题：先复现与缩小范围，再定位根因。线索：server.log 第 42 行'
    await expect.poll(() => state.chatBodies).toEqual([expectedPrompt])
    await expect(page.getByText(expectedPrompt).first()).toBeVisible()
  })

  test('启动失败就地展示错误并支持重试', async ({ page, context }) => {
    const state: MockState = {
      templateRequests: [],
      startBodies: [],
      chatBodies: [],
      lastPrompt: '',
      startError: true,
    }
    await context.addCookies([
      {
        name: 'colax.auth.v1',
        value: encodeURIComponent(
          JSON.stringify({
            email: 'scene@colax.test',
            userId: 'user-scene-1',
            accessToken: 'mock-token',
            refreshToken: 'mock-refresh',
          }),
        ),
        url: process.env.HOLA_URL ?? 'http://127.0.0.1:5175',
      },
    ])
    await installMocks(page, state)
    await page.goto('/')

    await page.getByTestId('open-template-dialog').click()
    await expect(page.getByTestId('scene-templates-dialog')).toBeVisible()
    await page.getByTestId('template-var-目标').fill('编译失败')
    await page.getByTestId('template-var-上下文').fill('tsc 输出')
    await page.getByTestId('template-submit').click()
    await expect(page.getByTestId('template-error')).toContainText('模版启动失败，请稍后重试')
    expect(state.chatBodies).toEqual([])

    state.startError = false
    await page.getByTestId('template-error').getByRole('button', { name: '重试' }).click()
    await expect(page.getByTestId('scene-templates-dialog')).toBeHidden()
    await expect.poll(() => state.chatBodies.length).toBe(1)
    expect(state.chatBodies[0]).toContain('编译失败')
  })

  test('Esc 关闭弹窗并归还焦点，场景无模版时展示空态', async ({ page, context }) => {
    const state: MockState = {
      templateRequests: [],
      startBodies: [],
      chatBodies: [],
      lastPrompt: '',
      startError: false,
    }
    await context.addCookies([
      {
        name: 'colax.auth.v1',
        value: encodeURIComponent(
          JSON.stringify({
            email: 'scene@colax.test',
            userId: 'user-scene-1',
            accessToken: 'mock-token',
            refreshToken: 'mock-refresh',
          }),
        ),
        url: process.env.HOLA_URL ?? 'http://127.0.0.1:5175',
      },
    ])
    await installMocks(page, state)
    await page.goto('/')

    const trigger = page.getByTestId('open-template-dialog')
    await trigger.click()
    await expect(page.getByTestId('scene-templates-dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('scene-templates-dialog')).toBeHidden()
    await expect(trigger).toBeFocused()

    await page.route('**/colax-api/hub/templates*', async (route) => {
      if (route.request().method() === 'GET') {
        return json(route, 200, { items: [] })
      }
      return route.continue()
    })
    await trigger.click()
    await expect(page.getByTestId('template-empty')).toContainText('该场景暂无可用模版')
  })
})
