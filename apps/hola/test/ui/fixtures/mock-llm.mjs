/**
 * @name mock-llm.mjs
 * @description 本地 OpenAI 兼容 stub：只用于 UI 冒烟里「真实完成一轮回复」的用例。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 本地 OpenAI 兼容 stub：只用于 UI 冒烟里「真实完成一轮回复」的用例。
 * 端口默认 4599；不需要任何密钥。
 */
import { createServer } from 'node:http'

const port = Number(process.env.MOCK_LLM_PORT ?? 4599)
/** 流式回复前的等待时间，供 UI 用例观察运行中的中间状态。 */
const streamDelay = Number(process.env.MOCK_LLM_STREAM_DELAY_MS ?? 0)
const reply = '这是本地体验模型的自动回复，用于验证完成用时与消息状态。'

const server = createServer((request, response) => {
  const url = request.url ?? ''
  if (request.method === 'GET' && url.endsWith('/models')) {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ object: 'list', data: [{ id: 'mock-chat', object: 'model' }] }))
    return
  }
  if (request.method !== 'POST' || !url.includes('/chat/completions')) {
    response.writeHead(404, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ error: { message: 'not found' } }))
    return
  }

  let raw = ''
  request.on('data', (chunk) => {
    raw += chunk
  })
  request.on('end', () => {
    let stream = false
    try {
      stream = JSON.parse(raw).stream === true
    } catch {
      stream = false
    }
    const created = Math.floor(Date.now() / 1000)
    if (!stream) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(
        JSON.stringify({
          id: 'chatcmpl-mock',
          object: 'chat.completion',
          created,
          model: 'mock-chat',
          choices: [
            { index: 0, message: { role: 'assistant', content: reply }, finish_reason: 'stop' },
          ],
          usage: { prompt_tokens: 8, completion_tokens: reply.length, total_tokens: 20 },
        }),
      )
      return
    }

    const sendStream = async () => {
      if (streamDelay > 0) {
        await new Promise((resolve) => {
          setTimeout(resolve, streamDelay)
        })
      }
      response.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      })
      const base = {
        id: 'chatcmpl-mock',
        object: 'chat.completion.chunk',
        created,
        model: 'mock-chat',
      }
      const send = (payload) => {
        response.write(`data: ${JSON.stringify(payload)}\n\n`)
      }
      send({
        ...base,
        choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }],
      })
      for (const piece of Array.from(reply)) {
        send({ ...base, choices: [{ index: 0, delta: { content: piece }, finish_reason: null }] })
      }
      send({ ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })
      response.write('data: [DONE]\n\n')
      response.end()
    }
    void sendStream()
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`mock-llm listening on http://127.0.0.1:${port}/v1`)
})
