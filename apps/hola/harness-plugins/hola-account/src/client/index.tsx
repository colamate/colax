/**
 * @name index.tsx
 * @description Hola account gate and menu for the Harness web client.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Hola account gate and menu for the Harness web client.
 *
 * - A full-screen gate blocks product usage until a Hola email session exists.
 * - The gate and the sidebar account menu both offer login and registration.
 * - After sign-in the launcher shows the email directly; the menu offers
 *   Settings and Sign out.
 * - Harness is single-user per Host, so signed-in browsers are routed to their
 *   own per-user Host; the auth cookie is shared across loopback Host ports.
 *
 * The auth cookie is the only session store: it is shared by every loopback
 * Host port, while localStorage is partitioned per origin. Reading both let
 * the sign-in Host and a user Host disagree about whether a session existed,
 * so each redirected to the other forever. Automatic navigation also carries
 * a one-hop "came from" marker so a bounce can never repeat indefinitely.
 * Production should use a secure, httpOnly-cookie-backed session instead.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
// Empty specifiers import only the modules' client-side type augmentations.
// oxlint-disable-next-line unicorn/require-module-specifiers
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
// oxlint-disable-next-line unicorn/require-module-specifiers
import type {} from '@deepseek-ai/dsh-client-ui-settings-account/client'
// oxlint-disable-next-line unicorn/require-module-specifiers
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { createHop, isBounce as isBounceHop, isSameOrigin, type RouteHop } from '@/client/hop.js'
import {
  AUTH_COOKIE_MAX_AGE_SECONDS,
  apiBaseFor,
  authCookieDomain,
  isLoginOrigin,
  loginHostnameFor,
  productHostnameFor,
  usesSharedOrigin,
} from '@/client/api-base.js'

const API_BASE = apiBaseFor(typeof location === 'undefined' ? '127.0.0.1' : location.hostname)
/** Legacy per-origin store; only removed now, never read (see `readAuth`). */
const STORAGE_KEY = 'colax.auth.v1'
/** Cookie shared by every loopback Harness Host (cookies ignore ports). */
const COOKIE_NAME = 'colax.auth.v1'
/** Records the automatic redirect that brought the browser to this origin. */
const ROUTE_COOKIE = 'colax.route.v1'
/** How recently the reverse hop must have happened to count as a bounce. */
const ROUTE_WINDOW_MS = 15_000
/** Same-origin Host route that reports which product user this Host serves. */
const HOST_IDENTITY_PATH = '/api/colax/identity'
/** Same-origin Host route that audits the model credentials this Host resolves. */
const HOST_HEALTH_PATH = '/api/colax/health'
const DEFAULT_PORTAL_URL = 'http://127.0.0.1:4517'

/** Required service: the UI slot registry. */
export const inject = ['slots']

type AuthMode = 'login' | 'register'

interface AuthState {
  readonly email: string
  readonly userId: string
  readonly accessToken: string
  readonly refreshToken: string
}

interface AuthResponse {
  readonly user: { readonly id: string; readonly email: string }
  readonly tokens: { readonly accessToken: string; readonly refreshToken: string }
}

interface HostIdentity {
  /** Product user this Host serves; `null` on the shared sign-in Host. */
  readonly userId: string | null
  /** Shared sign-in Host to return to after sign-out. */
  readonly portalUrl: string
}

/** One credential the Host found inconsistent with its provider. */
interface CredentialWarning {
  readonly ref: string
  readonly provider: string
  readonly prefix: string
  readonly looksLike?: string
  readonly message: string
}

/** One-shot guard for the same-origin Host token hop, so a refusal cannot loop. */
const BOOTSTRAP_KEY = 'colax.bootstrap.v1'

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) {
      const value = entry.slice(prefix.length)
      return value === '' ? undefined : decodeURIComponent(value)
    }
  }
  return undefined
}

function parseAuth(raw: string | undefined | null): AuthState | undefined {
  if (raw === undefined || raw === null || raw === '') {
    return undefined
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AuthState>
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string'
    ) {
      return parsed as AuthState
    }
  } catch {
    return undefined
  }
  return undefined
}

function readAuth(): AuthState | undefined {
  // The cookie is the single source of truth: it is shared by every loopback
  // Host port, whereas localStorage is partitioned per origin. The old
  // localStorage fallback is what made the sign-in Host believe a session
  // existed after a user Host had signed out, bouncing the browser forever.
  // Clear any stale per-origin copy whenever the shared cookie says signed out.
  const stored = parseAuth(readCookie(COOKIE_NAME))
  if (stored !== undefined) {
    return stored
  }
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage can be unavailable in hardened browsers.
  }
  return undefined
}

function writeAuth(next: AuthState): void {
  // `originOf` is a pure helper; the Domain attribute is what carries the
  // session from the sign-in origin to the product origin.
  const domain = authCookieDomain(location.hostname)
  const suffix = domain === undefined ? '' : `; Domain=${domain}`
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(next))}; path=/${suffix}; SameSite=Lax; max-age=${AUTH_COOKIE_MAX_AGE_SECONDS}`
}

function clearAuth(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage errors during sign-out.
  }
  // Clear both variants: an older build wrote a host-only cookie, and the
  // current build writes one scoped to the product domain.
  document.cookie = `${COOKIE_NAME}=; path=/; SameSite=Lax; max-age=0`
  const domain = authCookieDomain(location.hostname)
  if (domain !== undefined) {
    document.cookie = `${COOKIE_NAME}=; path=/; Domain=${domain}; SameSite=Lax; max-age=0`
  }
}

function readHop(): RouteHop | undefined {
  const raw = readCookie(ROUTE_COOKIE)
  if (raw === undefined) {
    return undefined
  }
  try {
    const hop = JSON.parse(raw) as Partial<RouteHop>
    if (typeof hop.from === 'string' && typeof hop.to === 'string' && typeof hop.at === 'number') {
      return hop as RouteHop
    }
  } catch {
    return undefined
  }
  return undefined
}

/** Forget the previous automatic hop so an explicit user action is never blocked. */
function clearHop(): void {
  document.cookie = `${ROUTE_COOKIE}=; path=/; SameSite=Lax; max-age=0`
}

/** Walk a page to the right Host, stopping after one round trip at most. */
function navigateTo(target: string): boolean {
  const targetOrigin = new URL(target, location.href).origin
  if (isSameOrigin(location.origin, targetOrigin)) {
    // Routing landed on the page we are already on: reloading it forever is
    // exactly the loop we must avoid. Surface the disagreement instead.
    return false
  }
  if (isBounceHop(readHop(), location.origin, targetOrigin, Date.now(), ROUTE_WINDOW_MS)) {
    return false
  }
  const hop = createHop(location.origin, targetOrigin, Date.now())
  document.cookie = `${ROUTE_COOKIE}=${encodeURIComponent(JSON.stringify(hop))}; path=/; SameSite=Lax; max-age=60`
  window.location.replace(target)
  return true
}

/** Ask the current Host which product user it serves. */
async function fetchHostIdentity(): Promise<{
  identity: HostIdentity
  reachable: boolean
  /** Set by nginx when it proxied this request to a per-user Host. */
  routed: boolean
}> {
  try {
    const response = await fetch(HOST_IDENTITY_PATH, {
      headers: { accept: 'application/json' },
    })
    const routed = response.headers.get('x-colax-host-routed') === '1'
    if (response.ok) {
      const body = (await response.json()) as Partial<HostIdentity>
      if (body.userId === null || typeof body.userId === 'string') {
        return {
          identity: {
            userId: body.userId,
            portalUrl: typeof body.portalUrl === 'string' ? body.portalUrl : DEFAULT_PORTAL_URL,
          },
          reachable: true,
          routed,
        }
      }
    }
  } catch {
    // An older Host without the identity route behaves like the sign-in Host,
    // but `reachable: false` keeps the caller from redirecting blind.
  }
  return {
    identity: { userId: null, portalUrl: DEFAULT_PORTAL_URL },
    reachable: false,
    routed: false,
  }
}

/** Ask the current Host whether its model credentials match their providers. */
async function fetchHostHealth(): Promise<readonly CredentialWarning[]> {
  try {
    const response = await fetch(HOST_HEALTH_PATH, { headers: { accept: 'application/json' } })
    if (!response.ok) {
      return []
    }
    const body = (await response.json()) as { credentialWarnings?: unknown }
    if (!Array.isArray(body.credentialWarnings)) {
      return []
    }
    return body.credentialWarnings.filter(
      (entry): entry is CredentialWarning =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as CredentialWarning).ref === 'string' &&
        typeof (entry as CredentialWarning).message === 'string',
    )
  } catch {
    // Diagnostics are best effort: an older Host simply reports nothing.
    return []
  }
}

/** Ask the Hola Server for this account's own Harness Host and its URL. */
async function ensureUserHost(auth: AuthState): Promise<string> {
  const response = await fetch(`${API_BASE}/hosts/ensure`, {
    method: 'POST',
    headers: { authorization: `Bearer ${auth.accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await errorMessage(response))
  }
  const body = (await response.json()) as { host?: { url?: string } }
  const url = body.host?.url
  if (typeof url !== 'string' || url === '') {
    throw new Error('服务器未返回 Harness Host 地址')
  }
  return url
}

/**
 * Each Harness Host mints its own browser-auth cookie, so on a deployed domain
 * the browser has to present that Host's bootstrap token once. The token is the
 * `?token=` already present in the URL the Server returns.
 */
function hostToken(url: string): string | undefined {
  try {
    const token = new URL(url, location.href).searchParams.get('token')
    return token === null || token === '' ? undefined : token
  } catch {
    return undefined
  }
}

function readBootstrap(): string | undefined {
  try {
    return window.sessionStorage.getItem(BOOTSTRAP_KEY) ?? undefined
  } catch {
    return undefined
  }
}

function writeBootstrap(token: string | undefined): void {
  try {
    if (token === undefined) {
      window.sessionStorage.removeItem(BOOTSTRAP_KEY)
    } else {
      window.sessionStorage.setItem(BOOTSTRAP_KEY, token)
    }
  } catch {
    // Storage can be unavailable in hardened browsers.
  }
}

/** URL on a sibling authority that shares this host and port. */
function originOf(hostname: string): string {
  const port = location.port === '' ? '' : `:${location.port}`
  return `${location.protocol}//${hostname}${port}`
}

/**
 * Sign-in page to send the browser to. On a deployed domain that is the
 * dedicated `login.` authority, never the loopback portal URL: the gate and the
 * user Hosts mint cookies with the same name, so they must not share an origin.
 */
function portalTarget(portalUrl: string | undefined): string {
  if (isLoginOrigin(location.hostname)) {
    return `${location.origin}/`
  }
  const loginHost = loginHostnameFor(location.hostname)
  if (loginHost !== undefined) {
    return `${originOf(loginHost)}/`
  }
  return portalUrl ?? DEFAULT_PORTAL_URL
}

/**
 * nginx appends `?next=<product origin>/` when it bounces an anonymous request
 * to the sign-in origin. Only the product origin is accepted, so a crafted link
 * cannot turn sign-in into an open redirect.
 */
function readNext(): string | undefined {
  const raw = new URLSearchParams(location.search).get('next')
  if (raw === null || raw === '') {
    return undefined
  }
  try {
    const target = new URL(raw, location.href)
    const expected = productHostnameFor(location.hostname)
    if (expected === undefined || target.hostname !== expected) {
      return undefined
    }
    return `${target.origin}${target.pathname === '' ? '/' : target.pathname}`
  } catch {
    return undefined
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string }
    return body.message ?? `HTTP ${response.status}`
  } catch {
    return `HTTP ${response.status}`
  }
}

const trigger: CSSProperties = {
  alignItems: 'center',
  background: 'transparent',
  border: 0,
  borderRadius: 8,
  color: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex',
  font: 'inherit',
  fontSize: 12,
  gap: 6,
  height: 32,
  justifyContent: 'flex-start',
  maxWidth: '100%',
  minWidth: 32,
  padding: '0 6px',
}

const menu: CSSProperties = {
  background: 'var(--dsh-color-surface, #fff)',
  border: '1px solid rgba(128, 128, 128, 0.35)',
  borderRadius: 10,
  bottom: 'calc(100% + 8px)',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.18)',
  color: 'inherit',
  display: 'grid',
  gap: 2,
  left: 0,
  minWidth: 168,
  padding: 6,
  position: 'absolute',
  zIndex: 1000,
}

const menuItem: CSSProperties = {
  ...trigger,
  borderRadius: 6,
  justifyContent: 'flex-start',
  padding: '0 10px',
  textAlign: 'left',
  width: '100%',
}

const overlay: CSSProperties = {
  alignItems: 'center',
  background: 'rgba(12, 16, 28, 0.82)',
  backdropFilter: 'blur(6px)',
  display: 'flex',
  inset: 0,
  justifyContent: 'center',
  padding: 20,
  position: 'fixed',
  zIndex: 10000,
}

const card: CSSProperties = {
  background: 'var(--dsh-color-surface, #fff)',
  border: '1px solid rgba(128, 128, 128, 0.3)',
  borderRadius: 18,
  boxShadow: '0 24px 80px rgba(0, 0, 0, 0.35)',
  color: 'inherit',
  display: 'grid',
  gap: 14,
  maxWidth: 360,
  padding: 28,
  width: '100%',
}

const banner: CSSProperties = {
  background: '#fff6e0',
  border: '1px solid #e0a32e',
  borderRadius: 12,
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.18)',
  color: '#6b4700',
  display: 'flex',
  fontSize: 12,
  gap: 12,
  left: '50%',
  maxWidth: 620,
  padding: '12px 14px',
  position: 'fixed',
  top: 14,
  transform: 'translateX(-50%)',
  width: 'calc(100% - 32px)',
  zIndex: 9000,
}

const input: CSSProperties = {
  background: 'transparent',
  border: '1px solid rgba(128, 128, 128, 0.45)',
  borderRadius: 8,
  color: 'inherit',
  font: 'inherit',
  fontSize: 13,
  padding: '9px 11px',
  width: '100%',
}

const primary: CSSProperties = {
  ...trigger,
  background: 'var(--dsh-color-accent, #2563eb)',
  borderColor: 'transparent',
  color: '#fff',
  height: 38,
  justifyContent: 'center',
  width: '100%',
}

const link: CSSProperties = {
  background: 'transparent',
  border: 0,
  color: 'var(--dsh-color-accent, #2563eb)',
  cursor: 'pointer',
  font: 'inherit',
  fontSize: 12,
  padding: 0,
}

/** Login / registration form, shared by the gate and the menu dialog. */
function AuthForm({
  mode,
  setMode,
  email,
  setEmail,
  password,
  setPassword,
  displayName,
  setDisplayName,
  busy,
  error,
  submit,
  onCancel,
}: {
  mode: AuthMode
  setMode: (mode: AuthMode) => void
  email: string
  setEmail: (value: string) => void
  password: string
  setPassword: (value: string) => void
  displayName: string
  setDisplayName: (value: string) => void
  busy: boolean
  error: string
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>
  onCancel?: () => void
}): ReactNode {
  const registering = mode === 'register'
  return (
    <form data-hola-account="auth-form" style={{ display: 'grid', gap: 12 }} onSubmit={submit}>
      <div>
        <strong style={{ fontSize: 16 }}>{registering ? '注册 Hola 账号' : 'Hola 邮箱登录'}</strong>
        <p style={{ fontSize: 12, margin: '6px 0 0', opacity: 0.75 }}>
          {registering ? '注册后即可使用 Hola 的全部功能。' : '登录后即可使用 Hola 的全部功能。'}
        </p>
      </div>

      {registering && (
        <input
          id="hola-display-name"
          name="displayName"
          aria-label="显示名称"
          autoComplete="nickname"
          placeholder="显示名称（可选）"
          style={input}
          type="text"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
      )}
      <input
        id="hola-email"
        name="email"
        aria-label="邮箱"
        autoComplete="username"
        autoFocus
        placeholder="you@example.com"
        style={input}
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <input
        id="hola-password"
        name="password"
        aria-label="密码"
        autoComplete={registering ? 'new-password' : 'current-password'}
        placeholder={registering ? '设置密码（至少 8 位）' : '密码'}
        style={input}
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        minLength={8}
        required
      />

      {error !== '' && (
        <span data-hola-account="error" style={{ color: '#d93025', fontSize: 12 }}>
          {error}
        </span>
      )}

      <button data-hola-account="submit" disabled={busy} style={primary} type="submit">
        {busy ? (registering ? '注册中…' : '登录中…') : registering ? '注册并登录' : '登录'}
      </button>

      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button
          type="button"
          style={link}
          onClick={() => setMode(registering ? 'login' : 'register')}
        >
          {registering ? '已有账号？登录' : '没有账号？注册'}
        </button>
        {onCancel !== undefined && (
          <button type="button" style={link} onClick={onCancel}>
            取消
          </button>
        )}
      </div>
    </form>
  )
}

/** Replacement account launcher with a login gate. */
function HolaLauncher({ wide, openSettings }: PropsRuntime<'settings.launcher'>) {
  const [auth, setAuth] = useState<AuthState | undefined>(readAuth)
  const [hostIdentity, setHostIdentity] = useState<HostIdentity | undefined>(undefined)
  const [warnings, setWarnings] = useState<readonly CredentialWarning[]>([])
  const [bannerHidden, setBannerHidden] = useState(false)
  const [checking, setChecking] = useState(true)
  const [redirecting, setRedirecting] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Report provider keys that cannot work before the next turn spends a request
  // on them. Best effort: a Host without the route simply says nothing.
  useEffect(() => {
    let live = true
    void fetchHostHealth().then((next) => {
      if (live) setWarnings(next)
    })
    return () => {
      live = false
    }
  }, [auth])

  // A stored token can be expired or revoked; validate it before granting
  // access. One Host serves exactly one product user, so a session that
  // belongs to another account (or a session opened on the shared sign-in
  // Host) is routed to that account's own Host instead of showing its data.
  useEffect(() => {
    let live = true

    async function validate(stored: AuthState): Promise<boolean> {
      try {
        const response = await fetch(`${API_BASE}/me`, {
          headers: { authorization: `Bearer ${stored.accessToken}` },
        })
        return response.ok
      } catch {
        // A network hiccup must not sign the user out of their local session.
        return true
      }
    }

    function blocked(message: string): void {
      setError(message)
      setRedirecting(true)
    }

    /**
     * Deployed domains keep one origin: the proxy routes the same URL to this
     * account's Host, but that Host mints its own browser cookie, so the first
     * visit has to pass its bootstrap token. Reloading first would only land on
     * the Host's "authentication required" page.
     */
    async function bootstrapHost(stored: AuthState): Promise<void> {
      setRedirecting(true)
      const url = await ensureUserHost(stored)
      const token = hostToken(url)
      if (token === undefined) {
        blocked('服务器未返回 Harness Host 的登录令牌，无法在同一域名内完成跳转。')
        return
      }
      if (readBootstrap() === token) {
        blocked('已用该令牌尝试进入 Host，但仍被拒绝。请退出后重新登录，或检查 Host 日志。')
        return
      }
      writeBootstrap(token)
      window.location.replace(`/?token=${encodeURIComponent(token)}`)
    }

    async function routeToOwner(stored: AuthState): Promise<void> {
      setRedirecting(true)
      try {
        if (usesSharedOrigin(location.hostname)) {
          await bootstrapHost(stored)
          return
        }

        const url = await ensureUserHost(stored)
        if (!live) {
          return
        }
        if (!navigateTo(url)) {
          blocked(
            '账号与当前 Host 的归属不一致，已停止自动跳转以免来回循环。请重试，或退出后重新登录。',
          )
        }
      } catch (cause) {
        if (!live) return
        // Stay on the routing screen: this Host belongs to another user, so it
        // must never fall back to a login form here. The overlay offers a retry
        // and a way back to the sign-in Host.
        setError(cause instanceof Error ? cause.message : String(cause))
        setRedirecting(true)
      }
    }

    /**
     * This page is served by the dedicated sign-in origin, which has its own
     * dsh-auth cookie and can only run the gate. A signed-in visitor must be
     * handed over to the product origin; the Host there still needs its own
     * bootstrap token, so it is passed along in the same navigation.
     */
    async function handOffToProduct(stored: AuthState): Promise<void> {
      setRedirecting(true)
      try {
        if (!(await validate(stored))) {
          if (!live) return
          clearAuth()
          clearHop()
          setAuth(undefined)
          return
        }
        const url = await ensureUserHost(stored)
        if (!live) return
        const token = hostToken(url)
        const productHost = productHostnameFor(location.hostname)
        const target =
          readNext() ?? (productHost === undefined ? undefined : `${originOf(productHost)}/`)
        if (token === undefined || target === undefined) {
          blocked('服务器未返回 Harness Host 的登录令牌，无法在同一域名内完成跳转。')
          return
        }
        window.location.replace(`${target}?token=${encodeURIComponent(token)}`)
      } catch (cause) {
        if (!live) return
        setError(cause instanceof Error ? cause.message : String(cause))
        setRedirecting(true)
      }
    }

    void (async () => {
      const stored = auth

      if (isLoginOrigin(location.hostname)) {
        if (stored !== undefined) {
          await handOffToProduct(stored)
          return
        }
        // No session: show the sign-in form, unless the gate itself rejects
        // this browser (it needs its own `?token=` bootstrap once).
        const probe = await fetchHostIdentity()
        if (!live) {
          return
        }
        setHostIdentity(probe.identity)
        if (!probe.reachable) {
          blocked('登录页尚未完成 Harness 认证。请用带 ?token= 的登录地址重新打开本页。')
          return
        }
        setChecking(false)
        return
      }

      const probe = await fetchHostIdentity()
      if (!live) {
        return
      }
      setHostIdentity(probe.identity)

      // An unreadable identity on a user Host is indistinguishable from the
      // shared sign-in Host. Redirecting from both sides in that state is what
      // produced the loop, so stop and let the user retry instead.
      if (!probe.reachable) {
        if (stored !== undefined && usesSharedOrigin(location.hostname)) {
          // The proxy already routed this request to the account's Host; the
          // Host rejects the browser until its own bootstrap token is used.
          await routeToOwner(stored)
          return
        }
        blocked('无法确认当前 Harness Host 的归属，已停止自动跳转以免来回循环。请重试。')
        return
      }

      // No session, but this Host belongs to someone: offering a login form
      // here would create sessions stamped with another user's scope.
      if (stored === undefined) {
        if (probe.identity.userId !== null) {
          setRedirecting(true)
          if (usesSharedOrigin(location.hostname)) {
            // Same origin: without the cookie the proxy serves the gate itself.
            window.location.reload()
            return
          }
          if (!navigateTo(probe.identity.portalUrl)) {
            blocked('登录态已失效，但返回登录页被拦截以避免来回循环。请重试。')
          }
          return
        }
        setChecking(false)
        return
      }

      if (!(await validate(stored))) {
        if (!live) return
        clearAuth()
        // This is an explicit state change, not an automatic hop: the retry
        // after signing in must not be mistaken for a bounce.
        clearHop()
        setAuth(undefined)
        return
      }

      if (probe.identity.userId === stored.userId) {
        writeBootstrap(undefined)
        setChecking(false)
        return
      }

      await routeToOwner(stored)
    })()

    return () => {
      live = false
    }
  }, [auth])

  function openAuth(next: AuthMode): void {
    setMode(next)
    setError('')
    setMenuOpen(false)
    setDialogOpen(true)
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const registering = mode === 'register'
      const response = await fetch(`${API_BASE}${registering ? '/auth/register' : '/auth/login'}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(registering && displayName.trim() !== '' ? { displayName: displayName.trim() } : {}),
        }),
      })
      if (!response.ok) {
        throw new Error(await errorMessage(response))
      }
      const body = (await response.json()) as AuthResponse
      const next: AuthState = {
        email: body.user.email,
        userId: body.user.id,
        accessToken: body.tokens.accessToken,
        refreshToken: body.tokens.refreshToken,
      }
      writeAuth(next)
      clearHop()
      // A fresh sign-in invalidates any previous Host bootstrap attempt.
      writeBootstrap(undefined)
      setAuth(next)
      setPassword('')
      setDialogOpen(false)
      setMenuOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function signOut(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      if (auth !== undefined) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken: auth.refreshToken }),
        })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      clearAuth()
      setAuth(undefined)
      setBusy(false)
      setMenuOpen(false)
      // A per-user Host must send the browser back to the sign-in origin;
      // otherwise the next account would land inside this account's Host. The
      // routing effect above also enforces this, but signing out is the one
      // moment where waiting for a round trip would expose a login form here.
      if (hostIdentity !== undefined && hostIdentity.userId !== null) {
        clearHop()
        if (usesSharedOrigin(location.hostname) && !isLoginOrigin(location.hostname)) {
          // Drop the cookie and leave for the dedicated sign-in origin. A plain
          // reload would also work (nginx bounces it), but a direct navigation
          // skips the extra round trip through a 401.
          window.location.replace(portalTarget(hostIdentity.portalUrl))
        } else if (!usesSharedOrigin(location.hostname)) {
          window.location.replace(hostIdentity.portalUrl)
        }
      }
    }
  }

  const signedIn = auth !== undefined
  const label = signedIn ? auth.email : '更多'
  const renderForm = (): ReactNode => (
    <AuthForm
      mode={mode}
      setMode={setMode}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      displayName={displayName}
      setDisplayName={setDisplayName}
      busy={busy}
      error={error}
      submit={submitAuth}
      {...(dialogOpen ? { onCancel: () => setDialogOpen(false) } : {})}
    />
  )

  return (
    <div style={{ display: 'flex', minWidth: 0, position: 'relative', width: '100%' }}>
      <button
        type="button"
        data-hola-account="trigger"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        style={trigger}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        {signedIn ? (
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {label}
          </span>
        ) : (
          <>
            <span aria-hidden="true" style={{ fontSize: 14 }}>
              ⋯
            </span>
            {wide && <span>{label}</span>}
          </>
        )}
      </button>

      {menuOpen && (
        <div data-hola-account="menu" style={menu} role="menu">
          <button
            type="button"
            data-hola-account="settings"
            role="menuitem"
            style={menuItem}
            onClick={() => {
              setMenuOpen(false)
              openSettings()
            }}
          >
            设置
          </button>
          {signedIn ? (
            <button
              type="button"
              data-hola-account="signout"
              role="menuitem"
              disabled={busy}
              style={menuItem}
              onClick={() => void signOut()}
            >
              {busy ? '退出中…' : '退出登录'}
            </button>
          ) : (
            <>
              <button
                type="button"
                data-hola-account="login-entry"
                role="menuitem"
                style={menuItem}
                onClick={() => openAuth('login')}
              >
                邮箱登录
              </button>
              <button
                type="button"
                data-hola-account="register-entry"
                role="menuitem"
                style={menuItem}
                onClick={() => openAuth('register')}
              >
                注册账号
              </button>
            </>
          )}
        </div>
      )}

      {dialogOpen &&
        createPortal(
          <div
            data-hola-account="login-dialog"
            style={overlay}
            onClick={() => setDialogOpen(false)}
          >
            <div style={card} onClick={(event) => event.stopPropagation()}>
              {renderForm()}
            </div>
          </div>,
          document.body,
        )}

      {!signedIn &&
        !checking &&
        !redirecting &&
        hostIdentity !== undefined &&
        hostIdentity.userId === null &&
        createPortal(
          <div data-hola-account="gate" style={overlay}>
            <div data-hola-account="gate-card" style={card}>
              {renderForm()}
            </div>
          </div>,
          document.body,
        )}

      {redirecting &&
        createPortal(
          <div data-hola-account="redirect" style={overlay}>
            <div data-hola-account="redirect-card" style={card}>
              {error === '' ? (
                <>
                  <strong style={{ fontSize: 16 }}>正在进入你的工作区</strong>
                  <p style={{ fontSize: 12, margin: 0, opacity: 0.75 }}>
                    每个账号使用独立的会话空间，正在为你启动专属 Harness Host…
                  </p>
                </>
              ) : (
                <>
                  <strong style={{ fontSize: 16 }}>无法进入你的工作区</strong>
                  <p
                    data-hola-account="redirect-error"
                    style={{ fontSize: 12, margin: 0, opacity: 0.85 }}
                  >
                    {error}
                  </p>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      type="button"
                      style={primary}
                      onClick={() => {
                        clearHop()
                        window.location.reload()
                      }}
                    >
                      重试
                    </button>
                    <button
                      type="button"
                      style={primary}
                      onClick={() => {
                        clearHop()
                        window.location.replace(portalTarget(hostIdentity?.portalUrl))
                      }}
                    >
                      回登录页
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}

      {warnings.length > 0 &&
        !bannerHidden &&
        createPortal(
          <div data-hola-account="model-warning" style={banner}>
            <div style={{ display: 'grid', flex: 1, gap: 6 }}>
              <strong style={{ fontSize: 13 }}>模型密钥可能无法通过校验</strong>
              {warnings.map((warning) => (
                <p key={warning.ref} data-hola-account-warning={warning.ref} style={{ margin: 0 }}>
                  {warning.message}
                </p>
              ))}
            </div>
            <button
              type="button"
              data-hola-account="dismiss-warning"
              style={{ ...link, alignSelf: 'flex-start', whiteSpace: 'nowrap' }}
              onClick={() => setBannerHidden(true)}
            >
              知道了
            </button>
          </div>,
          document.body,
        )}
    </div>
  )
}

/** Replace the shipped "更多 / 登录" launcher in the sidebar foot. */
export function apply(ctx: ClientContext): void {
  // The shipped launcher entry still owns `settings.launcher.notifications`;
  // declaring it again here would collide with that entry, so this replacement
  // claims only the launcher slot itself.
  ctx.slots.inject('settings.launcher', () =>
    ctx.slots.register(
      {
        name: 'settings.launcher',
        priority: -1,
        inject: () => ({}),
      },
      HolaLauncher,
    ),
  )
}
