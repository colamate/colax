/**
 * @name index.ts
 * @description Hola chat streaming bridge.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Hola chat streaming bridge.
 *
 * The SDK JSON-RPC profile only exposes durable `session.event` records, which
 * land after a whole model attempt finishes. The agent loop also emits
 * transient `agent/assistant-stream` frames per token; this plugin forwards
 * those frames to the Server as marked stderr lines so Hola can render
 * reasoning and answers while the model is still generating.
 *
 * stderr is the only safe side channel: stdout is reserved for JSON-RPC.
 */
import type { Context } from '@deepseek-ai/cordis'

/** Plugin label for diagnostics. */
export const name = 'chat-stream-bridge'

/** Minimal shape of a transient assistant frame chunk. */
export interface AssistantChunk {
  type?: string
  text?: string
}

/** One chunk frame emitted by the agent loop. */
export interface AssistantStreamFrame {
  type: 'start' | 'chunk' | 'end'
  chunk?: AssistantChunk
}

/** Payload forwarded to the Server for one session. */
export interface StreamPayload {
  sessionId: string
  frame: AssistantStreamFrame
}

/** Candidate stderr prefix; includes a record separator to stay unambiguous. */
const DEFAULT_MARKER = '__COLAX_STREAM__'

/**
 * Serialize one transient frame as a single marked stderr line.
 *
 * @param marker configured line prefix
 * @param payload session id plus frame
 * @returns newline-terminated line
 */
export function streamLine(marker: string, payload: StreamPayload): string {
  return `${marker}${JSON.stringify(payload)}\n`
}

/** Minimal agent shape carried by the event payload. */
interface AgentLike {
  session?: { id?: unknown }
}

/**
 * Subscribe to transient assistant frames and mirror them to stderr.
 *
 * @param ctx host plugin context
 */
export async function apply(ctx: Context): Promise<void> {
  const marker = (process.env.COLAX_CHAT_STREAM_MARKER ?? DEFAULT_MARKER).trim()
  if (marker === '') {
    return
  }
  const on = (
    ctx as unknown as {
      on(
        event: string,
        handler: (payload: { agent?: AgentLike; frame?: AssistantStreamFrame }) => void,
      ): () => void
    }
  ).on.bind(ctx)

  await ctx.effect(() => {
    const dispose = on('agent/assistant-stream', (payload) => {
      const sessionId = payload.agent?.session?.id
      const frame = payload.frame
      if (sessionId === undefined || frame === undefined) {
        return
      }
      // Only text and reasoning deltas carry user-visible content; tool frames
      // are already persisted through durable session events.
      if (frame.type !== 'chunk' || frame.chunk === undefined) {
        return
      }
      const chunkType = frame.chunk.type
      if (chunkType !== 'text-delta' && chunkType !== 'reasoning-delta') {
        return
      }
      if (typeof frame.chunk.text !== 'string' || frame.chunk.text === '') {
        return
      }
      process.stderr.write(streamLine(marker, { sessionId: String(sessionId), frame }))
    })
    return () => {
      dispose()
    }
  })
}
