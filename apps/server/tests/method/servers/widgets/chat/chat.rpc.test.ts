/**
 * @name chat.rpc.test.ts
 * @description 自动化测试：parseRpcFrame
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it } from 'vitest'

import {
  JsonRpcTransport,
  parseRpcFrame,
  parseStreamLine,
  serverRequestResult,
} from '../../../../../src/servers/widgets/chat/chat.rpc.js'
import type { RpcFrame } from '../../../../../src/servers/widgets/chat/chat.types.js'

/** 最小的子进程替身：可写 stdin，stdout/stderr 为真实流以喂给 readline。 */
class FakeChild extends EventEmitter {
  written: string[] = []
  stdin = {
    writable: true,
    write: (chunk: string) => {
      this.written.push(chunk)
    },
  }
  stdout = new PassThrough()
  stderr = new PassThrough()
  kill = () => true
}

function emitLine(child: FakeChild, frame: unknown): void {
  child.stdout.write(`${JSON.stringify(frame)}\n`)
}

function lineTransport() {
  const child = new FakeChild()
  const transport = new JsonRpcTransport(child as never)
  return { child, transport }
}

describe('parseRpcFrame', () => {
  it('解析合法帧并丢弃空行与脏数据', () => {
    expect(parseRpcFrame('')).toBeUndefined()
    expect(parseRpcFrame('not-json')).toBeUndefined()
    expect(parseRpcFrame('{"jsonrpc":"2.0","id":1,"result":{}}')).toMatchObject({ id: 1 })
  })
})

describe('parseStreamLine', () => {
  it('只接受带标记的瞬态帧', () => {
    const payload = parseStreamLine(
      '__COLAX_STREAM__{"sessionId":"s1","frame":{"type":"chunk","chunk":{"type":"text-delta","text":"你"}}}',
    )
    expect(payload?.sessionId).toBe('s1')
    expect(payload?.frame.chunk?.text).toBe('你')
    expect(parseStreamLine('ordinary log line')).toBeUndefined()
    expect(parseStreamLine('__COLAX_STREAM__not-json')).toBeUndefined()
  })
})

describe('serverRequestResult', () => {
  it('审批默认拒绝、提问默认取消、未知方法不挂死', () => {
    expect(serverRequestResult('approval/request')).toEqual({ outcome: 'rejected' })
    expect(serverRequestResult('user-question/ask')).toEqual({ cancelled: true })
    expect(serverRequestResult('future/method')).toEqual({})
  })
})

describe('JsonRpcTransport', () => {
  it('request 能收到对应 id 的响应', async () => {
    const { child, transport } = lineTransport()
    const pending = transport.request('session/prompt', { sessionId: 's1' })
    const sent = JSON.parse(child.written[0] as string) as { id: number; method: string }
    emitLine(child, { jsonrpc: '2.0', id: sent.id, result: { ok: true } })
    await expect(pending).resolves.toEqual({ ok: true })
    transport.close()
  })

  it('error 响应转为 Error 并透出服务端消息', async () => {
    const { child, transport } = lineTransport()
    const pending = transport.request('session/prompt', {})
    const sent = JSON.parse(child.written[0] as string) as { id: number }
    emitLine(child, { jsonrpc: '2.0', id: sent.id, error: { message: 'boom' } })
    await expect(pending).rejects.toThrow('boom')
    transport.close()
  })

  it('server-to-client 请求自动 fail-closed 应答', async () => {
    const { child, transport } = lineTransport()
    emitLine(child, { jsonrpc: '2.0', id: 7, method: 'approval/request' })
    await new Promise((resolve) => setImmediate(resolve))
    await new Promise((resolve) => setTimeout(resolve, 20))
    const reply = JSON.parse(child.written[0] as string) as { id: number; result: unknown }
    expect(reply.id).toBe(7)
    expect(reply.result).toEqual({ outcome: 'rejected' })
    transport.close()
  })

  it('server-to-client 请求可由自定义处理器异步决定应答', async () => {
    const child = new FakeChild()
    let release: ((result: Record<string, unknown>) => void) | undefined
    const transport = new JsonRpcTransport(child as never, undefined, (frame) => {
      if (frame.method !== 'approval/request') return undefined
      return new Promise((resolve) => {
        release = resolve
      })
    })
    emitLine(child, { jsonrpc: '2.0', id: 9, method: 'approval/request' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(child.written).toHaveLength(0)
    release?.({ outcome: 'approved' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(JSON.parse(child.written[0] as string)).toEqual({
      jsonrpc: '2.0',
      id: 9,
      result: { outcome: 'approved' },
    })
    emitLine(child, { jsonrpc: '2.0', id: 10, method: 'future/method' })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(JSON.parse(child.written[1] as string)).toEqual({
      jsonrpc: '2.0',
      id: 10,
      result: {},
    })
    transport.close()
  })

  it('notification 只分发给订阅者', async () => {
    const { child, transport } = lineTransport()
    const seen: string[] = []
    transport.onNotification((frame: RpcFrame) => {
      if (frame.method !== undefined) seen.push(frame.method)
    })
    emitLine(child, { jsonrpc: '2.0', method: 'session.event' })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(seen).toEqual(['session.event'])
    transport.close()
  })
})
