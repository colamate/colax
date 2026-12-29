/**
 * @name chat.service.ts
 * @description Hola 内嵌 AI 对话的流式编排层。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Hola 内嵌 AI 对话的流式编排层。
 * 历史读取、事件投影与内容块解析分别下沉到 chat.history / chat.notices / chat.content，
 * 本文件只负责单轮流式对话状态机与帧转发。
 */
import { env } from '@common/libs/env.js'
import { friendlyChatError } from '@widget/chat/chat-errors.js'
import { clearLiveActivity, recordLiveFrame } from '@widget/chat/chat-live.js'
import {
  clearSessionError,
  isSessionRunning,
  markSessionError,
  markSessionRunning,
} from '@widget/chat/chat-status.js'
import { badRequest, conflict } from '@common/libs/app-error.js'
import {
  appendEvent,
  getSessionPlanMode,
  saveSessionPlan,
  setSessionPermissionPreset,
  toggleSessionPlanMode,
} from '@widget/session/session.service.js'
import { isPermissionPresetId } from '@widget/chat/chat.permissions.js'
import { ensureRuntime } from '@widget/chat/chat.runtime.js'
import { suggestSessionTitle } from '@widget/chat/title.service.js'
import { parseSlashCommand } from '@widget/chat/chat.commands.js'
import { parseGoalCommand, withGoalContext } from '@widget/chat/chat.goal.js'
import {
  mergeDeliverable,
  toolCallDeliverable,
  toolCallDelivered,
  type DeliverableFile,
} from '@widget/chat/chat.deliverables.js'
import {
  clearSessionGoal,
  readSessionGoal,
  setSessionGoal,
  setSessionGoalStatus,
} from '@widget/session/session.goal.js'
import { eventBlocks, readUsage, textOfBlocks } from '@widget/chat/chat.content.js'
import {
  cancelSessionApprovals,
  onApprovalEvent,
  parseApprovalRequest,
  requestApproval,
} from '@widget/chat/chat.approvals.js'
import {
  cancelSessionQuestions,
  onQuestionEvent,
  parseQuestionRequest,
  requestQuestion,
} from '@widget/chat/chat.questions.js'
import { noticeFromEvent, subagentNotice } from '@widget/chat/chat.notices.js'
import { createIdleWatchdog, type IdleWatchdog } from '@widget/chat/chat.timeout.js'
import {
  expandSkillPrompt,
  resolveSkillCommand,
  type SkillInvocation,
} from '@widget/chat/chat.skills.js'
import type { ChatFrame, ChatNotice, SessionLike } from '@widget/chat/chat.types.js'

export {
  startChatRuntimeSweeper,
  stopChatRuntime,
  stopChatRuntimes,
  stopChatSessions,
} from '@widget/chat/chat.runtime.js'
export { noticeFromEvent, subagentNotice }
export { lastUserText, listChatMessages } from '@widget/chat/chat.history.js'
export type { ChatHistoryPage } from '@widget/chat/chat.history.js'
export type { ChatFrame, ChatMessage, ChatTool } from '@widget/chat/chat.types.js'

/**
 * 发送一轮用户消息并流式转发模型输出。
 * Harness 回合结束后 resolve；进入流式阶段后不再抛错，错误通过 `error` 帧传递。
 *
 * @param ownerId 会话归属用户
 * @param session 会话投影
 * @param text 用户输入
 * @param emit SSE 帧回调
 * @param options.appendUser 是否先落库用户消息（regenerate 时为 false）
 * @throws {AppError} 消息为空或会话正忙时抛出
 */
export async function streamChat(
  ownerId: string,
  session: SessionLike,
  text: string,
  emit: (frame: ChatFrame) => void,
  options: {
    appendUser?: boolean
    attachments?: readonly {
      fileId?: string
      name: string
      kind?: 'file' | 'image' | 'link'
      size?: number
    }[]
  } = {},
): Promise<void> {
  const trimmed = text.trim()
  if (trimmed === '') {
    throw badRequest('消息不能为空', 'CHAT_EMPTY_MESSAGE')
  }
  const slashCommand = parseSlashCommand(trimmed)
  let skillInvocation: { skill: SkillInvocation; args: string } | null = null
  if (slashCommand.kind === 'unknown') {
    // 未知斜杠命令先尝试按已启用技能解析；仍无匹配则拒绝，绝不降级为普通提示词。
    const skill = await resolveSkillCommand(ownerId, slashCommand.name)
    if (skill === null) {
      throw badRequest(
        slashCommand.name === '' ? '无效的命令输入：/' : `未知命令：/${slashCommand.name}`,
        'CHAT_UNKNOWN_COMMAND',
      )
    }
    skillInvocation = { skill, args: slashCommand.args }
  }
  // 并发提交先拒绝，避免 reject 的 starting 帧覆盖正在运行回合的实时快照。
  if (isSessionRunning(session.id)) {
    throw conflict('该会话正在回复，请稍后再发', 'CHAT_BUSY')
  }
  let watchdog: IdleWatchdog | undefined
  // 所有帧同时写入实时快照：前端断开 SSE 后仍能轮询到进度。
  // 任何帧都代表模型/工具仍有活动，用于重置空闲超时看门狗。
  const send = (frame: ChatFrame): void => {
    watchdog?.touch()
    recordLiveFrame(session.id, frame)
    emit(frame)
  }
  send({ type: 'status', status: 'starting' })
  if (slashCommand.kind === 'command' && slashCommand.command.name === 'plan') {
    // 计划模式由产品侧管理：不依赖模型即可进入/退出，下一条普通回复将保存为计划文档。
    const enabled = await toggleSessionPlanMode(ownerId, session.id, slashCommand.args)
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
    const notice: ChatNotice = {
      kind: 'command',
      status: 'done',
      title: enabled ? '已进入计划模式' : '已退出计划模式',
      detail: enabled ? '下一条回复将作为计划文档等待审阅' : '继续普通对话',
    }
    await appendEvent(ownerId, session.id, { type: 'chat/notice', payload: { ...notice } })
    send({ type: 'notice', notice })
    send({ type: 'done' })
    clearLiveActivity(session.id)
    return
  }
  if (slashCommand.kind === 'command' && slashCommand.command.name === 'goal') {
    const parsed = parseGoalCommand(slashCommand.args)
    let goal = await readSessionGoal(session.id)
    if (parsed.action === 'set') goal = await setSessionGoal(ownerId, session.id, parsed.text)
    else if (parsed.action === 'pause')
      goal = await setSessionGoalStatus(ownerId, session.id, 'paused')
    else if (parsed.action === 'resume')
      goal = await setSessionGoalStatus(ownerId, session.id, 'active')
    else if (parsed.action === 'clear') goal = await clearSessionGoal(ownerId, session.id)
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
    const title =
      parsed.action === 'set'
        ? '已设置目标'
        : parsed.action === 'pause'
          ? '已暂停目标'
          : parsed.action === 'resume'
            ? '已恢复目标'
            : parsed.action === 'clear'
              ? '已清除目标'
              : '当前目标'
    const notice: ChatNotice = {
      kind: 'command',
      status: 'done',
      title,
      ...(goal.goalText === null
        ? { detail: '尚未设置目标' }
        : { detail: `${goal.goalText}${goal.goalStatus === 'paused' ? '（已暂停）' : ''}` }),
    }
    await appendEvent(ownerId, session.id, { type: 'chat/notice', payload: { ...notice } })
    send({ type: 'notice', notice })
    send({ type: 'done' })
    clearLiveActivity(session.id)
    return
  }
  const planModeActive = await getSessionPlanMode(session.id)
  const activeGoal = await readSessionGoal(session.id)
  const runtime = await ensureRuntime(ownerId, session)
  const responseModel = runtime.model
  if (runtime.busy) {
    throw conflict('该会话正在回复，请稍后再发', 'CHAT_BUSY')
  }
  runtime.busy = true
  runtime.lastUsed = Date.now()
  markSessionRunning(session.id, true)
  clearSessionError(session.id)
  const attachments = options.attachments ?? []
  if (options.appendUser !== false) {
    await appendEvent(ownerId, session.id, {
      type: 'chat/user',
      payload: {
        text: trimmed,
        ...(attachments.length === 0 ? {} : { attachments }),
      },
    })
    // 标题生成是旁路增强：不阻塞首轮回复，失败静默回退首句标题；斜杠命令不生成标题。
    if (!trimmed.startsWith('/')) {
      void suggestSessionTitle(ownerId, session.id, trimmed, {
        providerKind: session.providerKind,
        model: session.model,
      }).catch(() => undefined)
    }
    if (skillInvocation !== null) {
      const notice: ChatNotice = {
        kind: 'skill',
        status: 'done',
        title: 'Instructions',
        detail: `技能：${skillInvocation.skill.name}`,
        instructions: skillInvocation.skill.instructions,
      }
      await appendEvent(ownerId, session.id, { type: 'chat/notice', payload: { ...notice } })
      send({ type: 'notice', notice })
    }
  }

  let settled = false
  let resolveTurn: (() => void) | undefined
  let rejectTurn: ((error: Error) => void) | undefined
  const turn = new Promise<void>((resolve, reject) => {
    resolveTurn = resolve
    rejectTurn = reject
  })
  void turn.catch(() => undefined)

  let persistQueue: Promise<unknown> = Promise.resolve()
  const persist = (type: string, payload: Record<string, unknown>): void => {
    persistQueue = persistQueue
      .then(() => appendEvent(ownerId, session.id, { type, payload }))
      .catch(() => undefined)
  }

  // 审批请求由 Host 经 JSON-RPC 发起：SSE 下发待审批卡，用户决定经 HTTP 接口回传并结算。
  const offApproval = onApprovalEvent(session.id, (event) => {
    if (event.type === 'approval-requested') {
      const notice: ChatNotice = {
        kind: 'approval',
        status: 'running',
        title: `等待审批：${event.approval.toolName}`,
        ...(event.approval.reason === undefined ? {} : { detail: event.approval.reason }),
      }
      persist('chat/notice', { ...notice })
      send({ type: 'approval-requested', approval: event.approval })
      send({ type: 'notice', notice })
      return
    }
    const approved = event.decision === 'approved'
    const title = approved
      ? '已允许工具调用'
      : event.source === 'timeout'
        ? '审批超时，已自动拒绝'
        : event.source === 'cancelled'
          ? '审批已取消，已自动拒绝'
          : '已拒绝工具调用'
    const notice: ChatNotice = {
      kind: 'approval',
      status: approved ? 'done' : 'error',
      title,
    }
    persist('chat/notice', { ...notice })
    send({
      type: 'approval-resolved',
      approvalId: event.approvalId,
      decision: event.decision,
      source: event.source,
    })
    send({ type: 'notice', notice })
  })
  const offQuestion = onQuestionEvent(session.id, (event) => {
    if (event.type === 'question-requested') {
      const first = event.question.items[0]
      const notice: ChatNotice = {
        kind: 'question',
        status: 'running',
        title: `等待回答：${first?.header ?? first?.question.slice(0, 30) ?? '代理提问'}`,
        detail: event.question.items.map((item) => item.question).join(' / '),
      }
      persist('chat/notice', { ...notice })
      send({ type: 'question-requested', question: event.question })
      send({ type: 'notice', notice })
      return
    }
    if (event.type === 'question-updated') {
      send({ type: 'question-updated', question: event.question })
      return
    }
    if (event.type === 'question-expired') {
      send({ type: 'question-expired', questionId: event.questionId })
      return
    }
    const detail = event.answers
      .map((answer) => {
        if (answer.skipped === true) return '已跳过'
        const selected = answer.selected.join('、')
        return [selected, answer.text ?? ''].filter((part) => part !== '').join(' ') || '已提交'
      })
      .join('；')
    const notice: ChatNotice = {
      kind: 'question',
      status: 'done',
      title: event.late ? '已补充回答' : '已回答提问',
      ...(detail === '' ? {} : { detail }),
    }
    persist('chat/notice', { ...notice })
    send({ type: 'question-resolved', questionId: event.questionId, late: event.late })
    send({ type: 'notice', notice })
  })
  runtime.setServerRequestHandler(async (frame) => {
    if (frame.method === 'approval/request') {
      const parsed = parseApprovalRequest(frame.params)
      const result = await requestApproval(session.id, parsed)
      return { outcome: result.decision }
    }
    if (frame.method === 'user-question/ask') {
      const parsed = parseQuestionRequest(frame.params)
      const result = await requestQuestion(session.id, parsed)
      return {
        cancelled: result.cancelled,
        ...(result.timedOut === true ? { timedOut: true } : {}),
        ...(result.answers === undefined ? {} : { answers: result.answers }),
      }
    }
    return undefined
  })

  const finish = (): void => {
    if (!settled) {
      settled = true
      clearSessionError(session.id)
      resolveTurn?.()
    }
  }
  const fail = (message: string): void => {
    if (!settled) {
      settled = true
      const friendly = friendlyChatError(message)
      markSessionError(session.id, friendly)
      persist('chat/error', { ...friendly })
      send({ type: 'error', ...friendly })
      rejectTurn?.(new Error(message))
    }
  }

  let wasStopped = false
  const markStopped = (): void => {
    if (settled) {
      return
    }
    settled = true
    wasStopped = true
    clearSessionError(session.id)
    void appendEvent(ownerId, session.id, {
      type: 'chat/stop',
      payload: { reason: 'user' },
    }).catch(() => undefined)
    send({ type: 'stopped' })
    resolveTurn?.()
  }

  let resolveCommand: (() => void) | undefined
  const commandDone = new Promise<void>((resolve) => {
    resolveCommand = resolve
  })
  let latestAssistantText = ''
  const toolArgs = new Map<string, { name: string; arguments: string }>()
  const changedFiles = new Map<string, DeliverableFile>()
  const deliveredFiles = new Map<string, DeliverableFile>()

  const offStream = runtime.onAssistantStream((payload) => {
    if (payload.sessionId !== session.id || payload.frame.type !== 'chunk') {
      return
    }
    const chunk = payload.frame.chunk
    if (chunk === undefined || typeof chunk.text !== 'string' || chunk.text === '') {
      return
    }
    if (chunk.type === 'text-delta') {
      send({ type: 'assistant-delta', text: chunk.text })
    } else if (chunk.type === 'reasoning-delta') {
      send({ type: 'reasoning-delta', text: chunk.text })
    }
  })

  const offNotification = runtime.onNotification((frame) => {
    // DSH 内部事件（如上下文压缩 compaction/*、step/start、llm/retry）不一定转成前端帧，
    // 但收到运行时通知说明回合仍在推进，必须重置空闲计时，避免长压缩被误判为超时。
    watchdog?.touch()
    if (frame.method === 'session.status') {
      const status = (frame.params as { status?: 'idle' | 'running' } | undefined)?.status
      if (status !== undefined) {
        send({ type: 'status', status })
      }
      return
    }
    if (frame.method === 'session.query.completed') {
      const params = frame.params as { sessionId?: string } | undefined
      if (params?.sessionId === session.id) resolveCommand?.()
      return
    }
    if (frame.method === 'subagent.started' || frame.method === 'subagent.finished') {
      const notice = subagentNotice(frame.method, frame.params, session.id)
      if (notice !== null) {
        persist('chat/notice', { ...notice })
        send({ type: 'notice', notice })
      }
      return
    }
    if (frame.method !== 'session.event') {
      return
    }
    const params = frame.params as
      { sessionId?: string; event?: Record<string, unknown> } | undefined
    if (params?.sessionId !== session.id || params.event === undefined) {
      return
    }
    const event = params.event
    const type = event.type
    if (type === 'assistant/message') {
      const blocks = eventBlocks(event)
      const reasoning = blocks
        .filter((block) => block.type === 'reasoning' && typeof block.text === 'string')
        .map((block) => block.text ?? '')
        .join('')
      if (reasoning !== '') {
        persist('chat/reasoning', { text: reasoning })
        send({ type: 'reasoning', text: reasoning })
      }
      const content = textOfBlocks(blocks)
      if (content !== '') {
        latestAssistantText = content
        const rawUsage = (event.data as { usage?: unknown } | undefined)?.usage
        const usage = readUsage(rawUsage)
        persist('chat/assistant', {
          text: content,
          ...(responseModel === '' ? {} : { model: responseModel }),
          ...(usage === undefined ? {} : { usage }),
        })
        send({
          type: 'assistant',
          text: content,
          ...(responseModel === '' ? {} : { model: responseModel }),
          ...(usage === undefined ? {} : { usage }),
        })
      }
      for (const block of blocks) {
        if (
          block.type === 'tool-call' &&
          typeof block.id === 'string' &&
          typeof block.name === 'string'
        ) {
          const call = { callId: block.id, name: block.name, arguments: block.arguments ?? '' }
          toolArgs.set(call.callId, { name: call.name, arguments: call.arguments })
          persist('chat/tool-call', call)
          send({ type: 'tool-call', ...call })
        }
      }
      return
    }
    if (type === 'tool/result') {
      const data = event.data as
        | {
            message?: { content?: unknown[]; toolCallId?: string; isError?: boolean }
            error?: { reason?: string }
          }
        | undefined
      const callId = data?.message?.toolCallId
      if (typeof callId === 'string') {
        const output = textOfBlocks(eventBlocks(event))
        const isError = data?.message?.isError === true || data?.error !== undefined
        const call = toolArgs.get(callId)
        if (call !== undefined && !isError) {
          const change = toolCallDeliverable(call.name, call.arguments, output, isError)
          if (change !== null) mergeDeliverable(changedFiles, change)
          const delivered = toolCallDelivered(call.name, call.arguments)
          if (delivered !== null) {
            mergeDeliverable(deliveredFiles, { path: delivered, added: 0, removed: 0 })
          }
        }
        persist('chat/tool-result', { callId, output, isError })
        send({ type: 'tool-result', callId, output, isError })
      }
      return
    }
    if (type === 'turn/end') {
      const reason = event.data as
        { reason?: { kind?: string; error?: { message?: string } } } | undefined
      if (reason?.reason?.kind === 'error') {
        fail(reason.reason.error?.message ?? '模型调用失败')
      } else {
        finish()
      }
      return
    }
    const notice = noticeFromEvent(typeof type === 'string' ? type : '', event.data)
    if (notice !== null) {
      persist('chat/notice', { ...notice })
      send({ type: 'notice', notice })
    }
  })
  const offExit = runtime.onExit((message) => {
    if (runtime.stopped) {
      markStopped()
    } else {
      fail(message)
    }
  })

  try {
    const basePrompt =
      skillInvocation === null
        ? trimmed
        : expandSkillPrompt(skillInvocation.skill, skillInvocation.args)
    const attachmentNote =
      attachments.length === 0
        ? ''
        : `\n\n[附件]\n${attachments
            .map((item) => `- ${item.name} (${item.kind ?? 'file'})`)
            .join('\n')}`
    const promptText = withGoalContext(basePrompt + attachmentNote, activeGoal)
    const contentBlocks = [{ type: 'text', text: promptText }]
    let waitFor: Promise<void> = turn
    if (slashCommand.kind === 'command') {
      // 斜杠输入只走 DSH 原生命令入口；Host 未按命令受理时报错，不回落为普通 prompt。
      const result = await runtime.request('session/query', {
        sessionId: session.id,
        contentBlocks,
      })
      const handled =
        typeof result === 'object' &&
        result !== null &&
        'kind' in result &&
        (result as { kind?: unknown }).kind === 'command'
      if (!handled) {
        throw new Error(`命令 /${slashCommand.command.name} 未被 Host 执行`)
      }
      if (slashCommand.command.name === 'permission' && isPermissionPresetId(slashCommand.args)) {
        await setSessionPermissionPreset(ownerId, session.id, slashCommand.args)
      }
      waitFor = commandDone
    } else {
      await runtime.request('session/prompt', {
        sessionId: session.id,
        contentBlocks,
      })
    }
    // 空闲超时：模型/工具持续有活动时不会触发；真正长时间无响应才停止运行时。
    // SDK 协议没有取消方法，只能关闭子进程；下一轮会重新拉起并 resume 持久化会话。
    watchdog = createIdleWatchdog(env.OPENBOT_CHAT_TIMEOUT_SECONDS * 1000, () => {
      if (settled) return
      settled = true
      runtime.close()
    })
    await Promise.race([waitFor, watchdog.promise])
    if ((changedFiles.size > 0 || deliveredFiles.size > 0) && !wasStopped) {
      const notice: ChatNotice = {
        kind: 'deliverables',
        status: 'done',
        title: changedFiles.size > 0 ? '变更文件' : '交付文件',
        ...(changedFiles.size === 0 ? {} : { files: [...changedFiles.values()] }),
        ...(deliveredFiles.size === 0 ? {} : { delivered: [...deliveredFiles.values()] }),
      }
      persist('chat/notice', { ...notice })
      send({ type: 'notice', notice })
    }
    if (planModeActive && latestAssistantText.trim() !== '' && !wasStopped) {
      await saveSessionPlan(ownerId, session.id, latestAssistantText.trim())
      const notice: ChatNotice = {
        kind: 'command',
        status: 'done',
        title: '计划已提交审阅',
        detail: '请在右侧栏审阅计划，可批准、驳回或忽略',
      }
      persist('chat/notice', { ...notice })
      send({ type: 'notice', notice })
    }
    await persistQueue
    if (!wasStopped) {
      send({ type: 'done' })
    }
  } catch (caught) {
    const friendly = friendlyChatError(caught instanceof Error ? caught.message : '会话失败')
    // 空闲超时是可继续的暂停态，不让会话列表显示成红色“异常”。
    if (friendly.code !== 'CHAT_TIMEOUT') markSessionError(session.id, friendly)
    persist('chat/error', { ...friendly })
    send({ type: 'error', ...friendly })
  } finally {
    watchdog?.dispose()
    cancelSessionApprovals(session.id)
    cancelSessionQuestions(session.id)
    runtime.setServerRequestHandler(undefined)
    offApproval()
    offQuestion()
    offStream()
    offNotification()
    offExit()
    // 回合结束必须清空实时快照，避免前端轮询到过期的进度。
    clearLiveActivity(session.id)
    runtime.busy = false
    markSessionRunning(session.id, false)
    clearLiveActivity(session.id)
    runtime.lastUsed = Date.now()
  }
}
