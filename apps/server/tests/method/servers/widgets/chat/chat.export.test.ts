/**
 * @name chat.export.test.ts
 * @description 自动化测试：会话导出渲染
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  buildSessionExportResult,
  renderSessionJson,
  renderSessionMarkdown,
  sessionExportFilename,
  type ExportableSession,
} from '../../../../../src/servers/widgets/chat/chat.export.js'
import type { ChatMessage } from '../../../../../src/servers/widgets/chat/chat.types.js'

const session: ExportableSession = {
  id: 'session-export-1',
  title: '导出回归 / v1',
  status: 'active',
  pinned: true,
  providerKind: 'deepseek',
  model: 'deepseek-chat',
  reasoningEffort: 'high',
  workspaceDir: '/tmp/export-work',
  contextWindow: 128_000,
  maxOutput: 8192,
  goalText: '完成导出',
  goalStatus: 'active',
  planMode: false,
  planDocument: '## 计划\n\n1. 导出 Markdown',
  planStatus: 'pending',
  createdAt: new Date('2026-12-18T01:00:00.000Z'),
  updatedAt: new Date('2026-12-18T02:00:00.000Z'),
}

const messages: ChatMessage[] = [
  {
    id: 1,
    role: 'user',
    text: '帮我导出会话',
    createdAt: '2026-12-18T01:01:00.000Z',
    attachments: [{ name: '需求.md' }],
  },
  {
    id: 2,
    role: 'reasoning',
    text: '先读文件再总结',
    createdAt: '2026-12-18T01:01:01.000Z',
  },
  {
    id: 3,
    role: 'assistant',
    text: '已经整理完成。',
    createdAt: '2026-12-18T01:01:02.000Z',
    model: 'deepseek-chat',
  },
  {
    id: 4,
    role: 'tool',
    text: 'write_file',
    createdAt: '2026-12-18T01:01:03.000Z',
    tool: {
      callId: 'call-1',
      name: 'write_file',
      arguments: '{"text":"```code```"}',
      output: 'ok',
      status: 'done',
    },
  },
  {
    id: 5,
    role: 'notice',
    text: '交付物',
    createdAt: '2026-12-18T01:01:04.000Z',
    notice: {
      kind: 'deliverables',
      status: 'done',
      title: '交付物',
      detail: '共 1 个文件',
      files: [{ path: 'docs/report.md', added: 12, removed: 2 }],
      delivered: [{ path: 'dist/report.txt', added: 0, removed: 0 }],
    },
  },
  { id: 6, role: 'stopped', text: '已停止生成', createdAt: '2026-12-18T01:01:05.000Z' },
  { id: 7, role: 'error', text: '模型超时', createdAt: '2026-12-18T01:01:06.000Z' },
]

describe('会话导出渲染', () => {
  it('Markdown 包含元信息、计划、消息、工具与交付物，并安全处理反引号围栏', () => {
    const markdown = renderSessionMarkdown(session, messages, new Date('2026-12-18T03:00:00.000Z'))
    expect(markdown).toContain('# 导出回归 / v1')
    expect(markdown).toContain('> 会话 ID：session-export-1')
    expect(markdown).toContain('> 导出时间：2026-12-18T03:00:00.000Z')
    expect(markdown).toContain('> 模型：deepseek / deepseek-chat')
    expect(markdown).toContain('> 目标：完成导出')
    expect(markdown).toContain('## 计划文档')
    expect(markdown).toContain('### 用户')
    expect(markdown).toContain('附件：`需求.md`')
    expect(markdown).toContain('### 思考过程')
    expect(markdown).toContain('### 助手 · deepseek-chat')
    expect(markdown).toContain('### 工具 · write_file')
    expect(markdown).toContain('````json')
    expect(markdown).toContain('### 通知 · 交付物')
    expect(markdown).toContain('- `docs/report.md`（+12 / -2）')
    expect(markdown).toContain('- `dist/report.txt`')
    expect(markdown).toContain('### 已停止')
    expect(markdown).toContain('### 错误')
  })

  it('空消息导出展示空态提示', () => {
    const markdown = renderSessionMarkdown(session, [], new Date('2026-12-18T03:00:00.000Z'))
    expect(markdown).toContain('_（暂无消息）_')
  })

  it('JSON 导出包含格式版本、会话元数据与完整消息', () => {
    const raw = renderSessionJson(session, messages, new Date('2026-12-18T03:00:00.000Z'))
    const parsed = JSON.parse(raw) as {
      format: string
      version: number
      exportedAt: string
      session: Record<string, unknown>
      messages: ChatMessage[]
    }
    expect(parsed.format).toBe('hola.session.export')
    expect(parsed.version).toBe(1)
    expect(parsed.exportedAt).toBe('2026-12-18T03:00:00.000Z')
    expect(parsed.session).toMatchObject({
      id: 'session-export-1',
      title: '导出回归 / v1',
      pinned: true,
      goalText: '完成导出',
      planStatus: 'pending',
      createdAt: '2026-12-18T01:00:00.000Z',
    })
    expect(parsed.messages).toHaveLength(messages.length)
    expect(parsed.messages[0]?.attachments?.[0]?.name).toBe('需求.md')
  })

  it('文件名清洗非法字符，空标题回退 session，格式决定扩展名与 MIME', () => {
    expect(sessionExportFilename(' 项目/计划: v1? ', 'markdown')).toBe('项目 计划 v1.md')
    expect(sessionExportFilename('\u0000\n', 'json')).toBe('session.json')
    const markdown = buildSessionExportResult(
      session,
      messages,
      'markdown',
      new Date('2026-12-18T03:00:00.000Z'),
    )
    expect(markdown.filename).toBe('导出回归 v1.md')
    expect(markdown.asciiFilename).toBe('session.md')
    expect(markdown.mimeType).toBe('text/markdown; charset=utf-8')
    const json = buildSessionExportResult(
      session,
      messages,
      'json',
      new Date('2026-12-18T03:00:00.000Z'),
    )
    expect(json.filename).toBe('导出回归 v1.json')
    expect(json.mimeType).toBe('application/json; charset=utf-8')
  })
})
