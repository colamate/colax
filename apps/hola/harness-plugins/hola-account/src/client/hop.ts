/**
 * @name hop.ts
 * @description Loop-breaker for the multi-Host routing in `hola-account`.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Loop-breaker for the multi-Host routing in `hola-account`.
 *
 * Every Host validates its own view of the session independently, so two Hosts
 * can each be "correct" and still redirect the browser to the other forever
 * (the sign-in Host sees a cookie the user Host cannot, or vice versa). The
 * browser remembers the last **automatic** redirect in a cookie shared by all
 * loopback ports; a navigation that exactly reverses that redirect is a bounce
 * and must be refused instead of executed.
 *
 * These helpers are pure so the guard can be unit tested without a browser.
 */

/** One automatic redirect, kept across ports in the `colax.route.v1` cookie. */
export interface RouteHop {
  /** Origin the redirect started from. */
  readonly from: string
  /** Origin it navigated to. */
  readonly to: string
  /** When it happened (epoch milliseconds). */
  readonly at: number
}

/** Build the marker for an automatic redirect about to be executed. */
export function createHop(from: string, to: string, at: number): RouteHop {
  return { from, to, at }
}

/**
 * Would navigating to `target` immediately undo the redirect that brought us to
 * `current`? Only the mirror image of the last hop counts: a host → portal →
 * host round trip.
 * @param hop - the last automatic redirect, if any.
 * @param current - origin of the page about to navigate.
 * @param target - origin it would navigate to.
 * @param now - current epoch milliseconds.
 * @param windowMs - how recent the reverse hop must be to count.
 */
export function isBounce(
  hop: RouteHop | undefined,
  current: string,
  target: string,
  now: number,
  windowMs: number,
): boolean {
  if (hop === undefined) {
    return false
  }
  return hop.from === target && hop.to === current && now - hop.at >= 0 && now - hop.at < windowMs
}

/** Would routing keep the browser on the page it is already on? */
export function isSameOrigin(current: string, target: string): boolean {
  return current === target
}
