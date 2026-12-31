/**
 * @name errors.ts
 * @description Hub 稳定错误码到中文提示的映射，避免直接展示原始异常。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 后端稳定错误码与中文文案映射。 */
export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  HUB_MANIFEST_INVALID: '资源声明不符合规范，请检查 manifest 内容',
  HUB_MANIFEST_TOO_LARGE: 'manifest 超过 256 KiB 上限，请精简后重试',
  HUB_MANIFEST_SCHEMA_INVALID: 'manifest 结构不符合要求，请检查字段格式',
  HUB_ASSET_NAME_INVALID: '资产名称仅支持小写字母、数字、点、下划线与连字符，长度 2-64',
  HUB_VERSION_INVALID: '版本号必须符合语义化 x.y.z 格式',
  HUB_VERSION_NOT_NEWER: '新版本必须高于当前版本',
  HUB_SECRET_PLAINTEXT: 'manifest 含明文密钥，请使用 ${HUB_SECRET:KEY} 占位符',
  HUB_URL_INVALID: '来源地址必须是合法的 https URL',
  HUB_URL_FORBIDDEN: '来源地址指向本机或私网，已拒绝',
  HUB_REVIEW_COMMENT_REQUIRED: '驳回或下架必须填写审核意见',
  HUB_UNAUTHORIZED: '请先登录 Hola 账号后重试',
  HUB_UNAUTHORIZED_MANAGER: '此操作需要 Hub 管理员身份，请先登录管理账号',
  HUB_ASSET_NOT_FOUND: '资产不存在或无权查看',
  HUB_ASSET_NOT_PUBLISHED: '该资产尚未发布，暂不可安装',
  HUB_ASSET_NAME_TAKEN: '同类型下已有同名资产，请更换名称',
  HUB_ASSET_NOT_REVIEWABLE: '当前状态不允许提交审核或编辑',
  HUB_INSTALL_UNSUPPORTED_SURFACE: '当前运行环境不支持该资产的安装形态',
  HUB_INSTALL_ALREADY_EXISTS: '已安装该资产，请检查我的安装列表',
  HUB_REQUIREMENT_NOT_FOUND: '需求不存在',
  HUB_REQUIREMENT_NOT_EDITABLE: '需求已进入开发流程或您无权修改',
  HUB_COMMENT_INVALID: '评论内容需为 1-1000 字',
  RATE_LIMITED: '操作过于频繁，请稍后再试',
  UNAUTHORIZED: '登录已过期，请重新登录',
  INVALID_TOKEN: '登录凭证已失效，请重新登录',
  INVALID_CREDENTIALS: '管理员邮箱或密码不正确',
  MISSING_PERMISSION: '当前管理员缺少执行此操作的权限',
  VALIDATION_ERROR: '提交内容不符合要求，请检查后重试',
  NETWORK_ERROR: '网络异常，请检查连接后重试',
}

/**
 * 根据错误码查找中文提示。
 *
 * @param code 后端返回的错误码，可能为空
 * @param fallback 未命中映射时的兜底文案
 * @returns 可直接展示给用户的中文提示
 */
export function errorMessage(code: string | undefined, fallback = '操作失败，请稍后重试'): string {
  return code === undefined ? fallback : (ERROR_MESSAGES[code] ?? fallback)
}
