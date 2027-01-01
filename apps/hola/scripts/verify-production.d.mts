/**
 * @name verify-production.d.mts
 * @description 生产验证脚本类型声明，供单测与构建期类型检查读取。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export const DEFAULT_ENDPOINTS: {
  hola: string
  api: string
  ucenter: string
  repo: string
}

export function expectedReleaseAssets(version: string): string[]

export function parseOAuthStatePayload(location: string | null | undefined): {
  p: string
  m: string
  r: string
  a?: string
  n: string
  e: number
}

export function parseChecksumFile(text: string): Map<string, string>

export function validateReleaseAssets(
  assets: Array<{ name: string; size: number }>,
  version: string,
): string[]

export function validateChecksumCoverage(
  checksums: Map<string, string>,
  assets: Array<{ name: string }>,
  version: string,
): string[]

export function validateOAuthStartLocation(
  location: string,
  expectedApp: string,
  expectedRedirect: string,
): string[]

export function verifyReleaseAssetDownloadable(
  url: string,
  name: string,
  headers: Record<string, string>,
  fetchImpl?: typeof fetch,
): Promise<void>

export function runOnlineChecks(endpoints?: typeof DEFAULT_ENDPOINTS): Promise<void>

export function runReleaseChecks(options?: {
  version?: string
  repo?: string
  token?: string
}): Promise<void>

export function readRootVersion(): string
