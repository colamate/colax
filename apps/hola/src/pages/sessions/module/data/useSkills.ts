/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useState } from 'react'

import { api } from '../../../../widgets/api/api'
import type { SkillItem } from '../../../../widgets/api/interface/assets'

/**
 * 读取当前用户已启用的 Skills，供 `/` 补全与技能命令识别使用。
 * 接口失败时静默降级为空列表，不影响普通命令。
 */
export function useSkills(): readonly SkillItem[] {
  const [skills, setSkills] = useState<readonly SkillItem[]>([])

  useEffect(() => {
    let active = true
    api
      .listSkills()
      .then((result) => {
        if (active) setSkills(result.skills.filter((skill) => skill.enabled))
      })
      .catch(() => {
        if (active) setSkills([])
      })
    return () => {
      active = false
    }
  }, [])

  return skills
}
