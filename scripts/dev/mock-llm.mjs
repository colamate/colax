/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

// Local OpenAI-compatible stub for offline harness development.
//
// The Harness routes model requests through pi-ai routes configured in
// `.dsh/profiles/<profile>/cordis.patch.yml`. Pointing a hand-declared route at
// this server exercises the full session pipeline (request → events → MySQL
// persistence) without reaching a real provider:
//
//   - id: llm-pi-ai
//     config:
//       providers:
//         colax-mock:
//           api: openai-completions
//           baseURL: http://127.0.0.1:4599/v1
//           apiKeyEnv: COLAX_MOCK_API_KEY
//           models:
//             - id: mock-chat
//               name: Mock Chat
//               reasoningEfforts: false
//
//   node scripts/dev/mock-llm.mjs
//
// It answers every chat completion with the same short sentence; it is not a
// test double for model behavior.
import { createServer } from 'node:http'

const PORT = Number(process.env.MOCK_PORT ?? 4599)
const MODEL = process.env.MOCK_MODEL ?? 'mock-chat'
const REPLY = process.env.MOCK_REPLY ?? 'colax-persistence-spike-ok'

function readBody(req) {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
    })
    req.on('end', () => resolve(raw))
  })
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`)

  if (req.method === 'GET' && url.pathname.endsWith('/models')) {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(
      JSON.stringify({
        object: 'list',
        data: [
          {
            id: MODEL,
            object: 'model',
            owned_by: 'colax-mock',
            context_window: 131072,
            max_output_tokens: 8192,
          },
        ],
      }),
    )
    return
  }

  if (req.method === 'POST' && url.pathname.endsWith('/chat/completions')) {
    const raw = await readBody(req)
    let stream = true
    try {
      stream = JSON.parse(raw || '{}').stream !== false
    } catch {
      // keep the streaming default
    }

    if (!stream) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify({
          id: 'chatcmpl-mock',
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: MODEL,
          choices: [
            { index: 0, message: { role: 'assistant', content: REPLY }, finish_reason: 'stop' },
          ],
          usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
        }),
      )
      return
    }

    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    })

    const base = {
      id: 'chatcmpl-mock',
      object: 'chat.completion.chunk',
      created: Math.floor(Date.now() / 1000),
      model: MODEL,
    }
    const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`)

    send({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content: REPLY } }] })
    send({
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
    })
    res.write('data: [DONE]\n\n')
    res.end()
    return
  }

  res.writeHead(404, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: { message: 'not found' } }))
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`mock-llm listening on http://127.0.0.1:${PORT}`)
})
