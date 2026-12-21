/**
 * @name session.files.ts
 * @description 单个上传附件的最大原始字节数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, eq } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import { holaSessionFiles } from '../../common/database/schema.js'
import { badRequest, notFound } from '../../common/libs/app-error.js'

/** 单个上传附件的最大原始字节数。 */
export const MAX_SESSION_FILE_BYTES = 4 * 1024 * 1024

export interface UploadedSessionFile {
  readonly id: string
  readonly name: string
  readonly mimeType: string
  readonly size: number
}

export interface SessionFileContent extends UploadedSessionFile {
  readonly buffer: Buffer
}

/**
 * 解码并校验 base64 上传内容，保存为会话附件文件。
 *
 * @param sessionId 会话 id（调用方已完成归属校验）
 * @param input 名称、MIME 与 base64 内容
 */
export async function saveSessionFile(
  sessionId: string,
  input: { name: string; mimeType: string; dataBase64: string },
): Promise<UploadedSessionFile> {
  const name = input.name.trim()
  if (name === '') throw badRequest('附件名称不能为空', 'FILE_NAME_REQUIRED')
  const mimeType = input.mimeType.trim().slice(0, 128) || 'application/octet-stream'
  const base64 = input.dataBase64.replace(/^data:[^;]+;base64,/, '')
  if (base64 === '' || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw badRequest('附件内容不是合法的 base64', 'FILE_INVALID_CONTENT')
  }
  const buffer = Buffer.from(base64, 'base64')
  if (buffer.length === 0) throw badRequest('附件内容为空', 'FILE_EMPTY')
  if (buffer.length > MAX_SESSION_FILE_BYTES) {
    throw badRequest('附件超过 4MB 上限', 'FILE_TOO_LARGE')
  }
  const id = randomUUID()
  await db.insert(holaSessionFiles).values({
    id,
    sessionId,
    name,
    mimeType,
    size: buffer.length,
    content: buffer.toString('base64'),
  })
  return { id, name, mimeType, size: buffer.length }
}

/** 读取会话附件二进制；不存在或不属于该会话时返回 404。 */
export async function readSessionFile(
  sessionId: string,
  fileId: string,
): Promise<SessionFileContent> {
  const [row] = await db
    .select()
    .from(holaSessionFiles)
    .where(and(eq(holaSessionFiles.id, fileId), eq(holaSessionFiles.sessionId, sessionId)))
    .limit(1)
  if (row === undefined) throw notFound('附件文件不存在', 'FILE_NOT_FOUND')
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    size: row.size,
    buffer: Buffer.from(row.content, 'base64'),
  }
}
