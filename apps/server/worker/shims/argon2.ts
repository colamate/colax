/**
 * @name argon2.ts
 * @description Workers 的 Argon2id 兼容实现：用纯 JS @noble/hashes 解析/生成 PHC 哈希。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { argon2id } from '@noble/hashes/argon2.js'

export interface Argon2Options {
  memoryCost?: number
  timeCost?: number
  parallelism?: number
  outputLen?: number
}

interface ParsedHash {
  m: number
  t: number
  p: number
  salt: Uint8Array
  hash: Uint8Array
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=+$/, '')
}

function base64ToBytes(text: string): Uint8Array {
  const normalized = text.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function randomSalt(): Uint8Array {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return bytes
}

function parseHash(encoded: string): ParsedHash | undefined {
  const parts = encoded.split('$')
  if (parts.length !== 6) return undefined
  const [, algorithm, versionPart, paramsPart, saltPart, hashPart] = parts
  if (algorithm !== 'argon2id' || versionPart !== 'v=19') return undefined
  if (
    paramsPart === undefined ||
    saltPart === undefined ||
    hashPart === undefined ||
    paramsPart === ''
  ) {
    return undefined
  }
  const params: Record<string, number> = {}
  for (const pair of paramsPart.split(',')) {
    const [key, raw] = pair.split('=')
    if (key === undefined || raw === undefined) return undefined
    const value = Number(raw)
    if (!Number.isFinite(value)) return undefined
    params[key] = value
  }
  const m = params.m
  const t = params.t
  const p = params.p
  if (m === undefined || t === undefined || p === undefined) return undefined
  try {
    return {
      m,
      t,
      p,
      salt: base64ToBytes(saltPart),
      hash: base64ToBytes(hashPart),
    }
  } catch {
    return undefined
  }
}

/**
 * 生成与 `@node-rs/argon2` 相同 PHC 格式的 Argon2id 哈希。
 *
 * @param password 明文密码
 * @param options 内存、轮次与并行度；默认值与 Node 侧一致
 * @returns `$argon2id$...` 编码字符串
 */
export async function hash(password: string, options: Argon2Options = {}): Promise<string> {
  const m = options.memoryCost ?? 19_456
  const t = options.timeCost ?? 2
  const p = options.parallelism ?? 1
  const dkLen = options.outputLen ?? 32
  const salt = randomSalt()
  const derived = argon2id(password, salt, { m, t, p, dkLen, version: 0x13 })
  return `$argon2id$v=19$m=${m},t=${t},p=${p}$${bytesToBase64(salt)}$${bytesToBase64(derived)}`
}

/**
 * 校验 Argon2id 哈希；损坏、参数越界或非 Argon2id 哈希返回 false。
 *
 * @param hashValue 数据库中的 PHC 哈希
 * @param password 待校验明文密码
 */
export async function verify(hashValue: string, password: string): Promise<boolean> {
  const parsed = parseHash(hashValue)
  if (parsed === undefined) return false
  try {
    const derived = argon2id(password, parsed.salt, {
      m: parsed.m,
      t: parsed.t,
      p: parsed.p,
      dkLen: parsed.hash.length,
      version: 0x13,
    })
    if (derived.length !== parsed.hash.length) return false
    // 固定时间比较，避免 digest 前缀命中时间差。
    let diff = 0
    for (let index = 0; index < derived.length; index += 1) {
      diff |= (derived[index] ?? 0) ^ (parsed.hash[index] ?? 0)
    }
    return diff === 0
  } catch {
    return false
  }
}
