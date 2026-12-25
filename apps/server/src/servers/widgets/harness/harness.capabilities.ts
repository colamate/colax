/**
 * @name harness.capabilities.ts
 * @description Harness 能力面注册表：哪些缝可直接用、哪些降级、哪些只是计划。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Harness 能力面注册表：哪些缝可直接用、哪些降级、哪些只是计划。
 *
 * Server 与前端只认这一份声明，避免把上游 `packages/*` 的目录结构
 * 散写在业务代码里；升级 `0.2.2-rc.5` 时先对这张表做 diff。
 */

export type CapabilityStatus = 'supported' | 'degraded' | 'planned'

export interface HarnessCapability {
  seam: string
  status: CapabilityStatus
  via: string
  note: string
}

const CAPABILITIES: readonly HarnessCapability[] = [
  {
    seam: 'sessionPersistence',
    status: 'supported',
    via: '@colax/session-persistence-mysql',
    note: 'MySQL 后端替换 JSONL，租约+批量提交，行按 userScope 隔离',
  },
  {
    seam: 'sdk',
    status: 'supported',
    via: 'dsh --profile sdk (stdio JSON-RPC)',
    note: 'Server 拉起子进程驱动对话；审批默认拒绝、提问默认取消，fail-closed',
  },
  {
    seam: 'workingDirectory',
    status: 'supported',
    via: 'initialize.cwd + session/working-directory/set',
    note: 'cwd 在启动时固定，目录变化重启运行时；set 调用尽力而为',
  },
  {
    seam: 'host.identity',
    status: 'supported',
    via: '@colax/hola-host /api/colax/identity',
    note: '每用户 Host 暴露归属，供登录门与 nginx 路由',
  },
  {
    seam: 'host.health',
    status: 'supported',
    via: '@colax/hola-host /api/colax/health',
    note: '密钥错配体检，BFF 只读聚合，探针失败降级不断连',
  },
  {
    seam: 'workspace',
    status: 'degraded',
    via: '本地 hola_projects 表 + Harness Workspace 镜像',
    note: '产品表是事实源；远端 workspace.* 经浏览器直连，BFF 不代答',
  },
  {
    seam: 'skills',
    status: 'degraded',
    via: '本地 skills 表 + ctx.remote.skills.list',
    note: '读走本地表，live 清单由浏览器经 remote 补齐',
  },
  {
    seam: 'mcpManager',
    status: 'degraded',
    via: '本地 hola_mcp_servers 表 + ctx.mcpManager',
    note: '配置归本地表，连接状态与 restart/probe 走远端',
  },
  {
    seam: 'agentPreset',
    status: 'degraded',
    via: '本地 agents 表 + AgentPresetRegistry',
    note: '预设与团队语义未统一前，本地表只存成员归属',
  },
  {
    seam: 'sessionQuery',
    status: 'degraded',
    via: 'ctx session-query',
    note: '会话搜索走产品 events 表，远端回放按需再接',
  },
  {
    seam: 'jobs',
    status: 'planned',
    via: 'ctx.jobs / job_* tools',
    note: '长任务观测预留，BFF 先返回空 degraded',
  },
  {
    seam: 'approval',
    status: 'supported',
    via: 'chat.rpc serverRequestResult',
    note: '无 UI 时审批拒绝、提问取消，绝不挂死整轮',
  },
  {
    seam: 'clientUiSlots',
    status: 'supported',
    via: 'SlotMap sidebar.brand / settings.launcher',
    note: '只声明上游空闲槽位，已占槽位不再重复声明',
  },
]

/**
 * 列出 Harness 能力面的当前状态。
 *
 * @returns 只读的能力声明数组，调用方可直接序列化返回
 */
export function listHarnessCapabilities(): HarnessCapability[] {
  return [...CAPABILITIES]
}
