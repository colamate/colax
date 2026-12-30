/**
 * @name argon2.ts
 * @description Workers 的 Argon2id 兼容实现：用 hash-wasm（WASM）解析/校验存量 PHC 哈希，避免纯 JS 内存超限。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { argon2Verify, argon2id } from 'hash-wasm'

export interface Argon2Options {
  memoryCost?: number
  timeCost?: number
  parallelism?: number
  outputLen?: number
}

/**
 * 生成 Argon2id 哈希；Worker 新密码已改为 WebCrypto PBKDF2，此实现仅保留接口兼容。
 *
 * @param password 明文密码
 * @param options 内存、轮次与并行度
 * @returns Argon2id PHC 编码字符串
 */
export async function hash(password: string, options: Argon2Options = {}): Promise<string> {
  const salt = new Uint8Array(16)
  crypto.getRandomValues(salt)
  return argon2id({
    password,
    salt,
    parallelism: options.parallelism ?? 1,
    iterations: options.timeCost ?? 2,
    memorySize: options.memoryCost ?? 19_456,
    hashLength: options.outputLen ?? 32,
    outputType: 'encoded',
  })
}

/**
 * 校验存量 Argon2id 哈希；损坏或非 Argon2 编码返回 false。
 *
 * @param hashValue 数据库中的 PHC 哈希
 * @param password 待校验明文密码
 */
export async function verify(hashValue: string, password: string): Promise<boolean> {
  try {
    return await argon2Verify({ password, hash: hashValue })
  } catch {
    return false
  }
}
