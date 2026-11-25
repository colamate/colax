/**
 * Loopback development keeps the direct Server address; every deployed domain
 * uses the same-origin `/colax-api/` proxy defined in `infra/nginx`.
 */
export function apiBaseFor(hostname: string): string {
  return hostname === '127.0.0.1' || hostname === 'localhost'
    ? 'http://127.0.0.1:3000'
    : '/colax-api'
}
