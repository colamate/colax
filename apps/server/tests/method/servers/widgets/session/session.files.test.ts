/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { saveSessionFile } from '../../../../../src/servers/widgets/session/session.files.js'

describe('上传附件校验', () => {
  it('拒绝空名称、空内容与非法 base64', async () => {
    await expect(
      saveSessionFile('s1', { name: '  ', mimeType: 'image/png', dataBase64: 'AAAA' }),
    ).rejects.toThrow('附件名称不能为空')
    await expect(
      saveSessionFile('s1', { name: 'a.png', mimeType: 'image/png', dataBase64: '' }),
    ).rejects.toThrow('附件内容不是合法的 base64')
    await expect(
      saveSessionFile('s1', { name: 'a.png', mimeType: 'image/png', dataBase64: '不是base64' }),
    ).rejects.toThrow('附件内容不是合法的 base64')
  })
})
