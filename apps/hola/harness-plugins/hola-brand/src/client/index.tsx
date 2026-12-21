/**
 * @name index.tsx
 * @description Hola brand occupant for the web client: the sidebar wordmark.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Hola brand occupant for the web client: the sidebar wordmark.
 *
 * The official brand package only claims these slots when the client is built
 * with `DSH_CLIENT_BUILD_PROFILE=official`, so a normal profile leaves them
 * free for the product's own occupant.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { createElement } from 'react'

/** Required service: the UI slot registry. */
export const inject = ['slots']

/** Sidebar wordmark rendered beside the brand mark. */
function HolaBrandName() {
  return createElement(
    'span',
    {
      'data-hola-brand': 'name',
      style: {
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '1.0625rem',
        fontWeight: 600,
        letterSpacing: '-0.02em',
        lineHeight: 1.2,
        color: 'inherit',
      },
    },
    'Hola',
  )
}

/**
 * Claim the sidebar brand-name slot.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.slots.inject('sidebar.brand.name', () =>
    ctx.slots.register({ name: 'sidebar.brand.name', priority: -1 }, HolaBrandName),
  )
  // ctx.slots.inject('sidebar.brand.mark', () =>
  //   ctx.slots.register({ name: 'sidebar.brand.mark', priority: -1 }, HolaBrandMarkHidden),
  // )
}
