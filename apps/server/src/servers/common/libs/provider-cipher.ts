/**
 * @name provider-cipher.ts
 * @description 加密供应商 API Key 后落库。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

import { env } from '@common/libs/env.js'

const VERSION = 'v1'
const IV_BYTES = 12

function key(): Buffer {
  const secret = env.PROVIDER_SECRET_KEY !== '' ? env.PROVIDER_SECRET_KEY : env.JWT_SECRET
  return createHash('sha256').update(secret).digest()
}

/**
 * 加密供应商 API Key 后落库。
 * 使用 AES-256-GCM 同时保证机密性与完整性；版本前缀为后续密钥轮换预留兼容空间。
 *
 * @param plaintext 明文密钥，调用方需保证非空
 * @returns 形如 `v1:<iv>:<tag>:<data>` 的可存储字符串
 */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [
    VERSION,
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':')
}

/**
 * 解密已存储的 API Key。
 * 兼容历史明文行：没有版本前缀时原样返回；声明为密文但校验失败时返回
 * `undefined`，避免把无效密文注入子进程环境变量。
 *
 * @param stored 数据库中的 `api_key_cipher` 值，可为空
 * @returns 明文密钥；无法解密时为 `undefined`
 */
export function decryptSecret(stored: string | null): string | undefined {
  if (stored === null || stored === '') {
    return undefined
  }
  const [version, ivPart, tagPart, dataPart] = stored.split(':')
  if (
    version !== VERSION ||
    ivPart === undefined ||
    tagPart === undefined ||
    dataPart === undefined
  ) {
    return stored
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(ivPart, 'base64'))
    decipher.setAuthTag(Buffer.from(tagPart, 'base64'))
    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, 'base64')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    return undefined
  }
}
