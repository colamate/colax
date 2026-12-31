/**
 * @name secret.ts
 * @description 邮箱验证码、一次性票据与 OAuth state 的 WebCrypto 原语（Node 与 Workers 通用）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { env } from '@common/libs/env.js'

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 计算输入的 SHA-256 十六进制摘要；用于一次性凭据落库。 */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 生成 base64url 随机令牌，默认 32 字节。 */
export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return toBase64Url(bytes)
}

/** 生成均匀分布的 6 位数字验证码（拒绝采样避免取模偏差）。 */
export function randomSixDigitCode(): string {
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000
  const buffer = new Uint32Array(1)
  let value = 0
  do {
    crypto.getRandomValues(buffer)
    value = buffer[0] ?? 0
  } while (value >= limit)
  return String(value % 1_000_000).padStart(6, '0')
}

/** 固定长度字符串常量时间比较，避免时序泄露。 */
export function constantTimeEqual(left: string, right: string): boolean {
  const a = encoder.encode(left)
  const b = encoder.encode(right)
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) {
    diff |= (a[index] ?? 0) ^ (b[index] ?? 0)
  }
  return diff === 0
}

/** 用 JWT_SECRET 对验证码做带盐哈希，避免明文落库。 */
export async function hashVerificationCode(email: string, code: string): Promise<string> {
  return sha256Hex(`${env.JWT_SECRET}:code:${email.toLowerCase()}:${code}`)
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(env.JWT_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
}

/** 为 OAuth state 生成签名，防止跨站伪造回调。 */
export async function signState(payload: string): Promise<string> {
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(), encoder.encode(payload))
  return toBase64Url(new Uint8Array(signature))
}

/** 校验 OAuth state 签名。 */
export async function verifyState(payload: string, signature: string): Promise<boolean> {
  const expected = await signState(payload)
  return constantTimeEqual(expected, signature)
}
