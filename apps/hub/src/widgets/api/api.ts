/**
 * @name api.ts
 * @description Hub API 聚合出口，页面只从此处导入业务接口、类型与纯校验。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export { API_BASE, ApiError, type ApiRequestOptions, type AuthMode } from './lib/http'
export {
  clearManagerSession,
  decodeUserSession,
  readManagerSession,
  readUserSession,
  writeManagerSession,
  type UserSession,
} from './lib/session'
export type {
  HubAsset,
  HubInstallation,
  HubRequirement,
  HubUser,
  ListResponse,
  ManagerSession,
  RequirementComment,
  AssetVersion,
} from './lib/types'
export {
  ASSET_NAME_PATTERN,
  MAX_MANIFEST_BYTES,
  PRD_REF_PATTERN,
  SEMVER_PATTERN,
  SECRET_HINT,
  SECRET_PLACEHOLDER_PATTERN,
  compareVersions,
  findPlaintextSecret,
  mapErrorCode,
  splitTags,
  validateAssetForm,
  validateComment,
  validateManifestText,
  validatePrdRef,
  validateRequirementForm,
  validateSourceUrl,
  type AssetFormValues,
  type FieldErrors,
  type ManifestValidationResult,
  type RequirementFormValues,
} from './lib/validation'
export {
  createAsset,
  createAssetVersion,
  deleteAsset,
  getAsset,
  getAssetForManager,
  installAsset,
  listAssets,
  submitAsset,
  updateAsset,
  type AssetQuery,
  type CreateAssetBody,
  type CreateVersionBody,
  type InstallAssetBody,
  type UpdateAssetBody,
} from './endpoints/assets'
export {
  listInstallations,
  uninstallInstallation,
  updateInstallation,
} from './endpoints/installations'
export {
  createComment,
  createRequirement,
  deleteRequirement,
  deleteRequirementAdmin,
  getRequirement,
  listComments,
  listRequirements,
  toggleVote,
  updateRequirementAdmin,
  type AdminRequirementBody,
  type CreateRequirementBody,
  type RequirementQuery,
} from './endpoints/requirements'
export {
  deprecateAsset,
  listReviews,
  loginManager,
  reviewAsset,
  toManagerSession,
  type ManagerLoginResult,
  type ReviewAssetBody,
} from './endpoints/admin'
export { getMe, listOAuthProviders, type MeResponse, type OAuthProvider } from './endpoints/auth'
