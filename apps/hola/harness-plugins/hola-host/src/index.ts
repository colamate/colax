/**
 * @name index.ts
 * @description Host half of the Hola product shell.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Host half of the Hola product shell.
 *
 * DeepSeek Harness is single-user by construction: one Host process owns one
 * workspace, one session store, and one agent runtime. Hola therefore runs one
 * Host per signed-in user (see `docs/architecture.md`), and each Host is
 * launched with `COLAX_USER_SCOPE=<user id>`.
 *
 * This plugin publishes that scope over `/api/colax/identity` so the browser
 * can tell whether it is on the shared sign-in Host or on its owner's Host, and
 * can route itself to the owner's Host when the two disagree. It leaks nothing
 * beyond the user's own id: the client learns the id from the verified token.
 *
 * `/api/colax/health` adds the credential audit. A key pasted into the wrong
 * provider slot makes every turn fail with an opaque vendor `401`; the audit
 * reports the mismatch in Chinese so the browser can say what to fix.
 */
import type { Context } from '@deepseek-ai/cordis'
// Empty specifier imports only the host-side `connection` service augmentation.
// oxlint-disable-next-line unicorn/require-module-specifiers
import type {} from '@deepseek-ai/dsh-client-connection'
// Type-only: brings the `ctx.credentials` augmentation and the branded ref type.
// oxlint-disable-next-line unicorn/require-module-specifiers
import type { CredentialProvider, CredentialRef } from '@deepseek-ai/dsh-credentials'
import z from '@deepseek-ai/schemastery'

import { CREDENTIAL_RULES, inspectCredential, type CredentialWarning } from './keys.js'

/** Plugin label for diagnostics. */
export const name = 'hola-host'

/** Plugin config. */
export interface Config {
  /** Shared Host that serves the sign-in gate; browser origin to return to on sign-out. */
  portalUrl?: string
}

/** Loader schema for the host-shell config. */
export const Config: z<Config> = z.object({
  portalUrl: z.string().default('http://127.0.0.1:4517'),
})

/** Required service: the browser connection transport. */
export const inject = ['connection']

/** Audit every configured provider key this Host would resolve on a turn. */
async function auditCredentials(ctx: Context): Promise<CredentialWarning[]> {
  const credentials = ctx.get('credentials') as CredentialProvider | undefined
  if (credentials === undefined) {
    return []
  }
  const warnings: CredentialWarning[] = []
  for (const rule of CREDENTIAL_RULES) {
    const resolved = await credentials.resolve(rule.ref as CredentialRef).catch(() => undefined)
    if (resolved === undefined) {
      continue
    }
    const warning = inspectCredential(rule, resolved.value)
    if (warning !== undefined) {
      warnings.push(warning)
    }
  }
  return warnings
}

export async function apply(ctx: Context, config: Config): Promise<void> {
  const scope = (process.env.COLAX_USER_SCOPE ?? '').trim()
  const portalUrl = config.portalUrl ?? 'http://127.0.0.1:4517'

  await ctx.effect(async () => {
    const disposeIdentity = ctx.connection.fetch.register({
      path: '/api/colax/identity',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () =>
        Response.json({
          userId: scope === '' ? null : scope,
          portalUrl,
        }),
    })
    const disposeHealth = ctx.connection.fetch.register({
      path: '/api/colax/health',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () =>
        Response.json({
          userId: scope === '' ? null : scope,
          portalUrl,
          credentialWarnings: await auditCredentials(ctx),
        }),
    })
    return () => {
      disposeIdentity()
      disposeHealth()
    }
  }, 'hola-host identity routes')

  ctx.logger.info(
    scope === ''
      ? 'hola-host: serving the shared sign-in gate (no user scope)'
      : `hola-host: serving product user "${scope}"`,
  )
}
