/**
 * @name password.ts
 * @description 密码哈希与校验：WebCrypto PBKDF2-SHA256 为当前格式，兼容校验存量 Argon2id 并在登录后重哈希。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { verify as verifyArgon2 } from '@node-rs/argon2'

/** 当前密码哈希前缀；Worker 与 Node 都使用原生 WebCrypto，避免纯 JS Argon2 拖垮 Worker。 */
export const PBKDF2_PREFIX = '$pbkdf2-sha256$'
/** PBKDF2 迭代次数；Cloudflare Workers WebCrypto 上限为 100000。 */
export const PBKDF2_ITERATIONS = 100_000
const SALT_BYTES = 16
const HASH_BYTES = 32
const MIN_ITERATIONS = 10_000
const MAX_ITERATIONS = 1_000_000

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null
  const normalized = text.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes
  } catch {
    return null
  }
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) {
    diff |= (left[index] ?? 0) ^ (right[index] ?? 0)
  }
  return diff === 0
}

async function derivePbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number,
  length: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const saltBytes = new Uint8Array(salt).buffer
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    key,
    length * 8,
  )
  return new Uint8Array(bits)
}

/**
 * 生成 PBKDF2-SHA256 密码哈希，格式：`$pbkdf2-sha256$i=<iterations>$<salt>$<hash>`。
 *
 * @param password 明文密码
 * @returns 可落库的编码哈希
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES)
  crypto.getRandomValues(salt)
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS, HASH_BYTES)
  return `${PBKDF2_PREFIX}i=${PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(derived)}`
}

interface ParsedPbkdf2 {
  iterations: number
  salt: Uint8Array
  hash: Uint8Array
}

function parsePbkdf2(hashValue: string): ParsedPbkdf2 | null {
  if (!hashValue.startsWith(PBKDF2_PREFIX)) return null
  const rest = hashValue.slice(PBKDF2_PREFIX.length)
  const parts = rest.split('$')
  if (parts.length !== 3) return null
  const [iterationPart, saltPart, hashPart] = parts
  if (
    iterationPart === undefined ||
    saltPart === undefined ||
    hashPart === undefined ||
    !iterationPart.startsWith('i=')
  ) {
    return null
  }
  const iterations = Number(iterationPart.slice(2))
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
    return null
  }
  const salt = base64UrlToBytes(saltPart)
  const hash = base64UrlToBytes(hashPart)
  if (salt === null || hash === null || salt.length === 0 || hash.length === 0) return null
  return { iterations, salt, hash }
}

/**
 * 校验密码哈希；PBKDF2 走 WebCrypto，存量 Argon2id 交给 `@node-rs/argon2`（Worker 映射到 WASM 兼容实现）。
 *
 * @param hashValue 数据库中的密码哈希
 * @param password 待校验明文密码
 * @returns 是否匹配；损坏或未知格式返回 false
 */
export async function verifyPassword(hashValue: string, password: string): Promise<boolean> {
  const parsed = parsePbkdf2(hashValue)
  if (parsed !== null) {
    try {
      const derived = await derivePbkdf2(
        password,
        parsed.salt,
        parsed.iterations,
        parsed.hash.length,
      )
      return constantTimeEqual(derived, parsed.hash)
    } catch {
      return false
    }
  }
  if (!hashValue.startsWith('$argon2')) return false
  try {
    return await verifyArgon2(hashValue, password)
  } catch {
    return false
  }
}

/**
 * 判断登录成功后是否需要把旧哈希重写为当前 PBKDF2 格式。
 *
 * @param hashValue 数据库中的密码哈希
 */
export function needsPasswordRehash(hashValue: string): boolean {
  return !hashValue.startsWith(PBKDF2_PREFIX)
}
