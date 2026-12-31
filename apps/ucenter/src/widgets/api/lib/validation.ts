/**
 * @name validation.ts
 * @description 用户中心表单与结构化资料的纯校验函数，前后端口径保持一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 邮箱基础格式校验（与后端 zod email 对齐）。 */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** GitHub 主页地址仅允许 https://github.com/<username>。 */
export const GITHUB_URL_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/?$/

/** 6 位数字邮箱验证码。 */
export const VERIFICATION_CODE_PATTERN = /^\d{6}$/

/** 常用国家/地区选项；用户也可输入其他值。 */
export const COUNTRIES = ['中国', '美国', '日本', '新加坡', '英国', '德国', '加拿大', '澳大利亚'] as const

export interface WorkExperienceInput {
  company: string
  role: string
  startDate?: string
  endDate?: string
  description?: string
}

export interface EducationInput {
  school: string
  degree?: string
  major?: string
  startDate?: string
  endDate?: string
  description?: string
}

export interface ProfileFormValues {
  displayName: string
  githubUrl: string
  country: string
  bio: string
  workExperience: WorkExperienceInput[]
  education: EducationInput[]
}

export interface FieldErrors {
  displayName?: string
  githubUrl?: string
  country?: string
  bio?: string
  workExperience?: string[]
  education?: string[]
}

/**
 * 规范化邮箱：去首尾空白并转小写。
 *
 * @param raw 用户输入
 * @returns 规范化后的邮箱
 */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

/** 判断邮箱格式是否合法且长度不超过 254。 */
export function isValidEmail(raw: string): boolean {
  const value = normalizeEmail(raw)
  return value.length <= 254 && EMAIL_PATTERN.test(value)
}

/** 判断密码是否满足最短 8 位、最长 128 位。 */
export function isValidPassword(raw: string): boolean {
  return raw.length >= 8 && raw.length <= 128
}

/** 判断 GitHub 地址是否合法（空字符串表示清空）。 */
export function isValidGithubUrl(raw: string): boolean {
  const value = raw.trim()
  return value === '' || (value.length <= 512 && GITHUB_URL_PATTERN.test(value))
}

/** 规范化 GitHub 地址：空值转空字符串，去掉尾部斜杠。 */
export function normalizeGithubUrl(raw: string): string {
  const value = raw.trim()
  return value === '' ? '' : value.replace(/\/+$/, '')
}

/** 判断 6 位数字验证码格式。 */
export function isValidVerificationCode(raw: string): boolean {
  return VERIFICATION_CODE_PATTERN.test(raw.trim())
}

/**
 * 校验工作经历数组；公司、职位必填且 ≤120 字，描述 ≤1000 字，最多 30 条。
 *
 * @param items 经历列表
 * @returns 与下标对应的错误文案数组，空字符串表示合法
 */
export function validateWorkExperience(items: WorkExperienceInput[]): string[] {
  if (items.length > 30) return ['工作经历最多 30 条']
  return items.map((item) => {
    if (!item.company.trim() || item.company.trim().length > 120) return '请填写公司名称（≤120 字）'
    if (!item.role.trim() || item.role.trim().length > 120) return '请填写职位（≤120 字）'
    if ((item.description ?? '').length > 1000) return '描述不能超过 1000 字'
    return ''
  })
}

/**
 * 校验教育经历数组；学校必填且 ≤120 字，其余字段有长度上限，最多 30 条。
 *
 * @param items 经历列表
 * @returns 与下标对应的错误文案数组，空字符串表示合法
 */
export function validateEducation(items: EducationInput[]): string[] {
  if (items.length > 30) return ['教育经历最多 30 条']
  return items.map((item) => {
    if (!item.school.trim() || item.school.trim().length > 120) return '请填写学校名称（≤120 字）'
    if ((item.degree ?? '').length > 80) return '学位不能超过 80 字'
    if ((item.major ?? '').length > 120) return '专业不能超过 120 字'
    if ((item.description ?? '').length > 1000) return '描述不能超过 1000 字'
    return ''
  })
}

/**
 * 校验个人资料表单，返回按字段分组的错误。
 *
 * @param values 表单值
 * @returns 无错误时返回空对象
 */
export function validateProfileForm(values: ProfileFormValues): FieldErrors {
  const errors: FieldErrors = {}
  const name = values.displayName.trim()
  if (name.length < 1 || name.length > 64) errors.displayName = '用户名不能为空且不超过 64 字'
  if (!isValidGithubUrl(values.githubUrl)) {
    errors.githubUrl = '请输入 https://github.com/<用户名> 或留空'
  }
  if (values.country.trim().length > 100) errors.country = '国家/地区不能超过 100 字'
  if (values.bio.length > 2000) errors.bio = '个人详情不能超过 2000 字'
  const work = validateWorkExperience(values.workExperience)
  if (work.some((item) => item !== '')) errors.workExperience = work
  const education = validateEducation(values.education)
  if (education.some((item) => item !== '')) errors.education = education
  return errors
}

/**
 * 将表单值转换为 PATCH /me/profile 请求体。
 *
 * @param values 表单值
 * @returns 已规范化的更新字段
 */
export function toProfileUpdate(values: ProfileFormValues): {
  displayName: string
  githubUrl: string
  country: string
  bio: string
  workExperience: WorkExperienceInput[]
  education: EducationInput[]
} {
  return {
    displayName: values.displayName.trim(),
    githubUrl: normalizeGithubUrl(values.githubUrl),
    country: values.country.trim(),
    bio: values.bio.trim(),
    workExperience: values.workExperience.map((item) => ({
      company: item.company.trim(),
      role: item.role.trim(),
      startDate: (item.startDate ?? '').trim(),
      endDate: (item.endDate ?? '').trim(),
      description: (item.description ?? '').trim(),
    })),
    education: values.education.map((item) => ({
      school: item.school.trim(),
      degree: (item.degree ?? '').trim(),
      major: (item.major ?? '').trim(),
      startDate: (item.startDate ?? '').trim(),
      endDate: (item.endDate ?? '').trim(),
      description: (item.description ?? '').trim(),
    })),
  }
}
