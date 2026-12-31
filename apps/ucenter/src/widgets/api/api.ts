/**
 * @name api.ts
 * @description 用户中心 API 聚合出口，页面只从此处导入业务接口与类型。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export { ApiError, API_BASE } from './lib/http'
export {
  authCookieDomain,
  buildAuthCookie,
  buildClearAuthCookies,
  clearAuth,
  decodeAuthSession,
  encodeAuthSession,
  readAuth,
  sessionFromAuthResult,
  writeAuth,
  type AuthSession,
} from './lib/session'
export { safeRedirectTarget } from '../lib/router'
export {
  COUNTRIES,
  normalizeEmail,
  normalizeGithubUrl,
  toProfileUpdate,
  validateProfileForm,
  validateWorkExperience,
  validateEducation,
  isValidEmail,
  isValidPassword,
  isValidGithubUrl,
  isValidVerificationCode,
  type EducationInput,
  type FieldErrors,
  type ProfileFormValues,
  type WorkExperienceInput,
} from './lib/validation'
export {
  consumeOAuthTicket,
  confirmEmailChange,
  listOAuthProviders,
  login,
  logout,
  oauthStartUrl,
  register,
  sendRegisterCode,
  requestEmailChange,
  resendVerification,
  unbindOAuth,
  verifyEmail,
  type AuthResult,
  type AuthTokens,
  type OAuthProvider,
  type OAuthProviderStatus,
  type PublicAccount,
  type RegisterCodeResult,
  type RegisterResult,
} from './endpoints/auth'
export {
  getMe,
  updateProfile,
  type MeResponse,
  type OAuthBinding,
  type UserProfile,
} from './endpoints/me'
