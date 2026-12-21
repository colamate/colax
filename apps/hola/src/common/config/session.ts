/**
 * @name session.ts
 * @description localStorage key for the product session mirror (the cookie is canonical for nginx routing).
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** localStorage key for the product session mirror (the cookie is canonical for nginx routing). */
export const SESSION_KEY = 'colax.hola.session.v1'

/** Product auth cookie lifetime: one day from sign-in. */
export const AUTH_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60
