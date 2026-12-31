/**
 * @name router.ts
 * @description 以 `/` 开头的合法路由路径。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify'

/** 以 `/` 开头的合法路由路径。 */
export type RoutePath = `/${string}`

/** 路由组：前缀与组内相对路径共同派生对外完整路径。 */
export interface RouteGroup<
  TPrefix extends string = string,
  TPaths extends Record<string, RoutePath> = Record<string, RoutePath>,
> {
  /** 注册到 Fastify 插件的前缀；空字符串表示直接挂在根路径。 */
  readonly prefix: TPrefix
  /** 相对前缀注册的路由路径，供各 `*.routes.ts` 直接引用。 */
  readonly path: TPaths
  /** 含前缀的完整路径，供测试、文档核对与跨模块引用。 */
  readonly full: { readonly [K in keyof TPaths]: string }
}

/**
 * 拼接路由前缀与子路径，并规范化分隔斜杠。
 *
 * @param prefix 路由前缀；空字符串表示根路径
 * @param path 相对路径或 `/` 根路由；必须非空
 * @returns 以 `/` 开头的完整路径，根路径返回 `/`
 */
export function joinRoutePath(prefix: string, path: string): string {
  const head = prefix.replace(/\/+$/, '')
  const tail = path.replace(/^\/+/, '').replace(/\/+$/, '')
  if (head === '') return tail === '' ? '/' : `/${tail}`
  return tail === '' ? head : `${head}/${tail}`
}

/**
 * 定义一组集中管理的路由路径。
 *
 * @param prefix 路由前缀；必须以 `/` 开头或为空字符串
 * @param path 组内相对路径表；值必须以 `/` 开头
 * @returns 同时包含前缀、相对路径与完整路径的只读路由组
 * @throws 路径格式不合法时抛出 Error，避免启动后才发现路由错位
 */
export function defineRouteGroup<
  const TPrefix extends string,
  const TPaths extends Record<string, RoutePath>,
>(prefix: TPrefix, path: TPaths): RouteGroup<TPrefix, TPaths> {
  if (prefix !== '' && !prefix.startsWith('/')) {
    throw new Error(`Route prefix must start with "/": ${prefix}`)
  }
  const full = Object.fromEntries(
    Object.entries(path).map(([key, value]) => [key, joinRoutePath(prefix, value)]),
  ) as { [K in keyof TPaths]: string }

  return { prefix, path, full }
}

/**
 * 按路由组前缀显式挂载业务路由插件。
 *
 * @param app Fastify 实例
 * @param group 路由组；仅使用其中的 `prefix`
 * @param plugin 业务路由插件
 * @returns 插件注册完成后 resolve
 * @throws Fastify 路由冲突或插件初始化失败时抛出
 */
export async function mountRouteGroup(
  app: FastifyInstance,
  group: Pick<RouteGroup, 'prefix'>,
  plugin: FastifyPluginAsync,
): Promise<void> {
  if (group.prefix === '') {
    await app.register(plugin)
    return
  }
  await app.register(plugin, { prefix: group.prefix })
}

/**
 * 服务端全部业务 API 路径的唯一事实源。
 *
 * 前缀决定 Fastify 插件挂载位置，`path` 供各路由模块注册处理器；
 * 新增或调整接口时只改这里，禁止在 `*.routes.ts` 中硬编码路径字符串。
 */
export const API_ROUTES = {
  health: defineRouteGroup('', {
    healthz: '/healthz',
    readyz: '/readyz',
  }),
  account: defineRouteGroup('', {
    me: '/me',
    profile: '/me/profile',
  }),
  auth: defineRouteGroup('/auth', {
    register: '/register',
    login: '/login',
    refresh: '/refresh',
    logout: '/logout',
    emailCode: '/email/code',
    emailVerify: '/email/verify',
    emailResend: '/email/resend',
    emailChangeRequest: '/email/change-request',
    emailChangeConfirm: '/email/change-confirm',
    oauthProviders: '/oauth/providers',
    oauthTicket: '/oauth/ticket',
    oauthStart: '/oauth/:provider/start',
    oauthCallback: '/oauth/:provider/callback',
    oauthUnbind: '/oauth/:provider',
  }),
  sessions: defineRouteGroup('/sessions', {
    root: '/',
    search: '/search',
    batchDelete: '/batch-delete',
    byId: '/:id',
    fork: '/:id/fork',
    branch: '/:id/branch',
    workspace: '/:id/workspace',
    workspaceSearch: '/:id/workspace/search',
    workspaceRaw: '/:id/workspace/raw',
    workspaceFile: '/:id/workspace/file',
    workspaceTerminal: '/:id/workspace/terminal',
    files: '/:id/files',
    fileContent: '/:id/files/:fileId/content',
    goal: '/:id/goal',
    goalStatus: '/:id/goal/status',
    planMode: '/:id/plan/mode',
    planDecision: '/:id/plan/decision',
    export: '/:id/export',
    events: '/:id/events',
  }),
  hosts: defineRouteGroup('/hosts', {
    ensure: '/ensure',
    route: '/route',
  }),
  chat: defineRouteGroup('/openbot/chat', {
    commands: '/commands',
    sessionJobs: '/sessions/:id/jobs',
    sessionSubagents: '/sessions/:id/subagents',
    sessionFeedback: '/sessions/:id/feedback',
    sessionApprovals: '/sessions/:id/approvals',
    sessionApproval: '/sessions/:id/approvals/:approvalId',
    sessionQuestions: '/sessions/:id/questions',
    sessionQuestion: '/sessions/:id/questions/:questionId',
    sessionQuestionHold: '/sessions/:id/questions/:questionId/hold',
    sessionStop: '/sessions/:id/stop',
    sessionMessages: '/sessions/:id/messages',
    sessionLive: '/sessions/:id/live',
    sessionRegenerate: '/sessions/:id/regenerate',
  }),
  fs: defineRouteGroup('/openbot/fs', {
    directories: '/directories',
  }),
  assets: defineRouteGroup('/openbot/assets', {
    capabilities: '/capabilities',
    marketSkillsSearch: '/market/skills/search',
    marketSkillImport: '/market/skills/import',
    marketMcpSearch: '/market/mcp/search',
    skills: '/skills',
    skillImport: '/skills/import',
    skill: '/skills/:id',
    skillProbe: '/skills/:id/probe',
    skillSync: '/skills/:id/sync',
    mcpServers: '/mcp-servers',
    mcpServerImport: '/mcp-servers/import',
    mcpServer: '/mcp-servers/:id',
    mcpServerProbe: '/mcp-servers/:id/probe',
    mcpServerRetry: '/mcp-servers/:id/retry',
    mcpServerSync: '/mcp-servers/:id/sync',
    agents: '/agents',
    agent: '/agents/:id',
  }),
  projects: defineRouteGroup('/openbot/projects', {
    root: '/',
    byId: '/:id',
  }),
  providers: defineRouteGroup('/openbot/providers', {
    root: '/',
    vendors: '/vendors',
    kinds: '/kinds',
    test: '/test',
    byId: '/:id',
  }),
  tasks: defineRouteGroup('/openbot/tasks', {
    root: '/',
    byId: '/:id',
  }),
  automations: defineRouteGroup('/openbot/automations', {
    root: '/',
    byId: '/:id',
    run: '/:id/run',
  }),
  resources: defineRouteGroup('/openbot/resources', {
    root: '/',
    byId: '/:id',
  }),
  harness: defineRouteGroup('/openbot/harness', {
    status: '/status',
  }),
  webcli: defineRouteGroup('/openbot/webcli', {
    status: '/status',
    daemonStart: '/daemon/start',
    daemonStop: '/daemon/stop',
    command: '/command',
    installInfo: '/install-info',
    install: '/install',
  }),
  hub: defineRouteGroup('/hub', {
    assets: '/assets',
    asset: '/assets/:id',
    assetVersions: '/assets/:id/versions',
    assetSubmit: '/assets/:id/submit',
    assetInstall: '/assets/:id/install',
    installations: '/installations',
    installation: '/installations/:id',
    requirements: '/requirements',
    requirement: '/requirements/:id',
    requirementVote: '/requirements/:id/vote',
    requirementComments: '/requirements/:id/comments',
    reviews: '/admin/reviews',
    review: '/admin/reviews/:assetId',
    deprecate: '/admin/assets/:id/deprecate',
    requirementAdmin: '/admin/requirements/:id',
    templates: '/templates',
    template: '/templates/:id',
    templateStart: '/templates/:id/start',
  }),
  manager: defineRouteGroup('/manager', {
    authLogin: '/auth/login',
    authRefresh: '/auth/refresh',
    authLogout: '/auth/logout',
    me: '/me',
    users: '/users',
    user: '/users/:id',
    userStatus: '/users/:id/status',
    userRoles: '/users/:id/roles',
    userOperator: '/users/:id/operator',
    roles: '/roles',
    role: '/roles/:code',
    permissions: '/permissions',
    managers: '/managers',
    manager: '/managers/:id',
    managerStatus: '/managers/:id/status',
    managerRoles: '/managers/:id/roles',
    auditLogs: '/audit-logs',
    holaSessionsDashboard: '/hola/sessions/dashboard',
    holaSessions: '/hola/sessions',
    holaSession: '/hola/sessions/:id',
    holaSessionPreview: '/hola/sessions/:id/preview',
    holaOperatorsDashboard: '/hola/operators/dashboard',
    holaOperators: '/hola/operators',
    holaOperator: '/hola/operators/:id',
  }),
} as const
