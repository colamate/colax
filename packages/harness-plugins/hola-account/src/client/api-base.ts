/**
 * Loopback development keeps the direct Server address; every deployed domain
 * uses the same-origin `/colax-api/` proxy defined in `infra/nginx`.
 */
export function apiBaseFor(hostname: string): string {
  return isLoopback(hostname) ? 'http://127.0.0.1:3000' : '/colax-api'
}

/**
 * Whether the browser must stay on one origin instead of jumping to a per-user
 * loopback port. On a deployed domain nginx routes the same URL to the signed-in
 * user's Host, and the auth cookie only travels within that origin.
 */
export function usesSharedOrigin(hostname: string): boolean {
  return !isLoopback(hostname)
}

function isLoopback(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost'
}
