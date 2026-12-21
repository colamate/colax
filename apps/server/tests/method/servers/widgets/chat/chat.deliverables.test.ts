/**
 * @name chat.deliverables.test.ts
 * @description 自动化测试：交付物工具调用解析
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  mergeDeliverable,
  toolCallDeliverable,
  toolCallDelivered,
} from '../../../../../src/servers/widgets/chat/chat.deliverables.js'

describe('交付物工具调用解析', () => {
  it('write_file 从内容估算新增行数，编辑类从输出 diff 统计增删', () => {
    expect(
      toolCallDeliverable(
        'write_file',
        JSON.stringify({ path: 'src/a.ts', content: 'one\ntwo\nthree' }),
        'written',
        false,
      ),
    ).toEqual({ path: 'src/a.ts', added: 3, removed: 0 })
    expect(
      toolCallDeliverable(
        'edit',
        JSON.stringify({ file_path: 'src/a.ts' }),
        '--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1,2 @@\n-old\n+new\n+extra',
        false,
      ),
    ).toEqual({ path: 'src/a.ts', added: 2, removed: 1 })
  })

  it('失败、非写工具或缺少路径返回 null；deliver 工具解析交付路径', () => {
    expect(toolCallDeliverable('bash', '{"command":"ls"}', '', false)).toBeNull()
    expect(toolCallDeliverable('write_file', '{}', 'ok', false)).toBeNull()
    expect(toolCallDeliverable('write_file', '{"path":"a.ts"}', 'err', true)).toBeNull()
    expect(toolCallDelivered('deliver_file', '{"path":"dist/app.zip"}')).toBe('dist/app.zip')
    expect(toolCallDelivered('bash', '{"path":"x"}')).toBeNull()
  })

  it('同路径多次修改合并行数', () => {
    const map = new Map<string, { path: string; added: number; removed: number }>()
    mergeDeliverable(map, { path: 'a.ts', added: 2, removed: 1 })
    mergeDeliverable(map, { path: 'a.ts', added: 3, removed: 4 })
    expect(map.get('a.ts')).toEqual({ path: 'a.ts', added: 5, removed: 5 })
  })
})
