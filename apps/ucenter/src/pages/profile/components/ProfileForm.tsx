/**
 * @name ProfileForm.tsx
 * @description 个人资料编辑表单：基础信息、工作经历与教育经历的结构化增删与保存。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  COUNTRIES,
  toProfileUpdate,
  updateProfile,
  validateProfileForm,
  type EducationInput,
  type FieldErrors,
  type OAuthBinding,
  type ProfileFormValues,
  type UserProfile,
  type WorkExperienceInput,
} from '@widget/api/api'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'

import styles from '../ProfilePage.module.css'

const EMPTY_WORK: WorkExperienceInput = {
  company: '',
  role: '',
  startDate: '',
  endDate: '',
  description: '',
}
const EMPTY_EDUCATION: EducationInput = {
  school: '',
  degree: '',
  major: '',
  startDate: '',
  endDate: '',
  description: '',
}

export interface ProfileFormProps {
  /** 当前服务端资料；作为表单初始值。 */
  profile: UserProfile
  /** 保存成功后同步最新资料与绑定状态。 */
  onSaved: (profile: UserProfile, oauth: OAuthBinding[]) => void
}

function fromProfile(profile: UserProfile): ProfileFormValues {
  return {
    displayName: profile.displayName ?? '',
    githubUrl: profile.githubUrl ?? '',
    country: profile.country ?? '',
    bio: profile.bio ?? '',
    workExperience: profile.workExperience ?? [],
    education: profile.education ?? [],
  }
}

/**
 * 渲染个人资料表单并调用 PATCH /me/profile。
 *
 * @param props 初始资料与保存回调
 * @returns 资料表单卡片
 */
export function ProfileForm({ profile, onSaved }: ProfileFormProps) {
  const [values, setValues] = useState<ProfileFormValues>(() => fromProfile(profile))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [customCountry, setCustomCountry] = useState(
    !COUNTRIES.includes(values.country as (typeof COUNTRIES)[number]) && values.country !== '',
  )

  const setField = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  const setWorkAt = (index: number, patch: Partial<WorkExperienceInput>) => {
    setValues((prev) => ({
      ...prev,
      workExperience: prev.workExperience.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    }))
  }

  const setEducationAt = (index: number, patch: Partial<EducationInput>) => {
    setValues((prev) => ({
      ...prev,
      education: prev.education.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setNotice(undefined)
    setError(undefined)
    const nextErrors = validateProfileForm(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setError('请修正标红的字段后再保存')
      return
    }
    setLoading(true)
    try {
      const result = await updateProfile(toProfileUpdate(values))
      setValues(fromProfile(result.profile))
      setCustomCountry(
        !COUNTRIES.includes((result.profile.country ?? '') as (typeof COUNTRIES)[number]) &&
          result.profile.country !== '',
      )
      onSaved(result.profile, result.oauth)
      setNotice('资料已保存')
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="profile-form-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="profile-form-title" className={styles.cardTitle}>
            个人资料
          </h2>
          <p className={styles.cardDesc}>展示在 Hola 账号中的基本信息与经历</p>
        </div>
      </div>

      {notice === undefined ? null : <Notice tone="success">{notice}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.grid}>
          <Field htmlFor="profile-display-name" label="用户名" error={errors.displayName}>
            <input
              id="profile-display-name"
              type="text"
              value={values.displayName}
              onChange={(event) => setField('displayName', event.target.value)}
              aria-invalid={errors.displayName === undefined ? undefined : true}
              maxLength={64}
            />
          </Field>
          <Field htmlFor="profile-github-url" label="GitHub 地址" error={errors.githubUrl}>
            <input
              id="profile-github-url"
              type="url"
              value={values.githubUrl}
              onChange={(event) => setField('githubUrl', event.target.value)}
              aria-invalid={errors.githubUrl === undefined ? undefined : true}
              placeholder="https://github.com/username"
            />
          </Field>
        </div>

        <Field htmlFor="profile-country" label="所在国家 / 地区" error={errors.country}>
          <div className={styles.inlineControls}>
            <select
              id="profile-country"
              value={customCountry ? '__custom__' : values.country}
              onChange={(event) => {
                if (event.target.value === '__custom__') {
                  setCustomCountry(true)
                  setField('country', '')
                } else {
                  setCustomCountry(false)
                  setField('country', event.target.value)
                }
              }}
              aria-invalid={errors.country === undefined ? undefined : true}
            >
              <option value="">未填写</option>
              {COUNTRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
              <option value="__custom__">其他（手动输入）</option>
            </select>
            {customCountry ? (
              <input
                aria-label="自定义国家或地区"
                type="text"
                value={values.country}
                onChange={(event) => setField('country', event.target.value)}
                placeholder="输入国家或地区"
                maxLength={100}
              />
            ) : null}
          </div>
        </Field>

        <Field htmlFor="profile-bio" label="个人详情" error={errors.bio} hint="最多 2000 字">
          <textarea
            id="profile-bio"
            rows={4}
            value={values.bio}
            onChange={(event) => setField('bio', event.target.value)}
            aria-invalid={errors.bio === undefined ? undefined : true}
            placeholder="介绍一下你自己、正在做的项目或关注的方向"
          />
        </Field>

        <div className={styles.section}>
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle}>工作经历</h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setField('workExperience', [...values.workExperience, { ...EMPTY_WORK }])
              }
            >
              <Plus size={16} aria-hidden="true" />
              添加经历
            </Button>
          </div>
          {errors.workExperience === undefined ? null : (
            <Notice tone="error">
              有 {errors.workExperience.filter((item) => item !== '').length} 条工作经历需要完善
            </Notice>
          )}
          {values.workExperience.length === 0 ? (
            <p className={styles.empty}>暂无工作经历，点击「添加经历」补充</p>
          ) : (
            <div className={styles.entries}>
              {values.workExperience.map((item, index) => (
                <div className={styles.entry} key={`work-${index}`}>
                  <div className={styles.entryHead}>
                    <span className={styles.entryIndex}>经历 {index + 1}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`删除第 ${index + 1} 条工作经历`}
                      onClick={() =>
                        setField(
                          'workExperience',
                          values.workExperience.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                  <div className={styles.grid}>
                    <Field
                      htmlFor={`work-company-${index}`}
                      label="公司"
                      error={errors.workExperience?.[index]}
                    >
                      <input
                        id={`work-company-${index}`}
                        type="text"
                        value={item.company}
                        onChange={(event) => setWorkAt(index, { company: event.target.value })}
                        aria-invalid={Boolean(errors.workExperience?.[index])}
                      />
                    </Field>
                    <Field htmlFor={`work-role-${index}`} label="职位">
                      <input
                        id={`work-role-${index}`}
                        type="text"
                        value={item.role}
                        onChange={(event) => setWorkAt(index, { role: event.target.value })}
                      />
                    </Field>
                    <Field htmlFor={`work-start-${index}`} label="开始时间">
                      <input
                        id={`work-start-${index}`}
                        type="text"
                        value={item.startDate ?? ''}
                        onChange={(event) => setWorkAt(index, { startDate: event.target.value })}
                        placeholder="2022-01"
                      />
                    </Field>
                    <Field htmlFor={`work-end-${index}`} label="结束时间">
                      <input
                        id={`work-end-${index}`}
                        type="text"
                        value={item.endDate ?? ''}
                        onChange={(event) => setWorkAt(index, { endDate: event.target.value })}
                        placeholder="至今"
                      />
                    </Field>
                  </div>
                  <Field htmlFor={`work-desc-${index}`} label="描述">
                    <textarea
                      id={`work-desc-${index}`}
                      rows={2}
                      value={item.description ?? ''}
                      onChange={(event) => setWorkAt(index, { description: event.target.value })}
                    />
                  </Field>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle}>教育经历</h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setField('education', [...values.education, { ...EMPTY_EDUCATION }])}
            >
              <Plus size={16} aria-hidden="true" />
              添加经历
            </Button>
          </div>
          {errors.education === undefined ? null : (
            <Notice tone="error">
              有 {errors.education.filter((item) => item !== '').length} 条教育经历需要完善
            </Notice>
          )}
          {values.education.length === 0 ? (
            <p className={styles.empty}>暂无教育经历，点击「添加经历」补充</p>
          ) : (
            <div className={styles.entries}>
              {values.education.map((item, index) => (
                <div className={styles.entry} key={`edu-${index}`}>
                  <div className={styles.entryHead}>
                    <span className={styles.entryIndex}>经历 {index + 1}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`删除第 ${index + 1} 条教育经历`}
                      onClick={() =>
                        setField(
                          'education',
                          values.education.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                  <div className={styles.grid}>
                    <Field
                      htmlFor={`edu-school-${index}`}
                      label="学校"
                      error={errors.education?.[index]}
                    >
                      <input
                        id={`edu-school-${index}`}
                        type="text"
                        value={item.school}
                        onChange={(event) => setEducationAt(index, { school: event.target.value })}
                        aria-invalid={Boolean(errors.education?.[index])}
                      />
                    </Field>
                    <Field htmlFor={`edu-degree-${index}`} label="学位">
                      <input
                        id={`edu-degree-${index}`}
                        type="text"
                        value={item.degree ?? ''}
                        onChange={(event) => setEducationAt(index, { degree: event.target.value })}
                        placeholder="本科 / 硕士"
                      />
                    </Field>
                    <Field htmlFor={`edu-major-${index}`} label="专业">
                      <input
                        id={`edu-major-${index}`}
                        type="text"
                        value={item.major ?? ''}
                        onChange={(event) => setEducationAt(index, { major: event.target.value })}
                      />
                    </Field>
                    <Field htmlFor={`edu-start-${index}`} label="开始时间">
                      <input
                        id={`edu-start-${index}`}
                        type="text"
                        value={item.startDate ?? ''}
                        onChange={(event) =>
                          setEducationAt(index, { startDate: event.target.value })
                        }
                      />
                    </Field>
                    <Field htmlFor={`edu-end-${index}`} label="结束时间">
                      <input
                        id={`edu-end-${index}`}
                        type="text"
                        value={item.endDate ?? ''}
                        onChange={(event) => setEducationAt(index, { endDate: event.target.value })}
                      />
                    </Field>
                  </div>
                  <Field htmlFor={`edu-desc-${index}`} label="描述">
                    <textarea
                      id={`edu-desc-${index}`}
                      rows={2}
                      value={item.description ?? ''}
                      onChange={(event) =>
                        setEducationAt(index, { description: event.target.value })
                      }
                    />
                  </Field>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.formFooter}>
          <Button type="submit" size="lg" loading={loading}>
            保存资料
          </Button>
        </div>
      </form>
    </section>
  )
}
