/**
 * @name SessionConfigDialog.tsx
 * @description 会话配置弹窗：标题、工作区、工作目录、成员与附件索引。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Alert } from '@/widgets/ui/alert'
import { Button } from '@/widgets/ui/button'
import { Checkbox } from '@/widgets/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/widgets/ui/dialog'
import { Input } from '@/widgets/ui/input'
import { Label } from '@/widgets/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/widgets/ui/select'
import { api } from '../../../../widgets/api/api'
import { describe } from '../../../../widgets/lib/describe-error'
import type { AgentItem } from '../../../../widgets/api/interface/assets'
import type { ProjectItem } from '../../../../widgets/api/interface/projects'
import type { SessionDetail } from '../../../../widgets/api/interface/sessions'
import { KIND_LABELS } from '../../lib/ui-text'
import { isManagedWorkspace } from '../../lib/workspace'
import type { AttachmentDraft } from '../../interface/types'
import styles from './SessionConfigDialog.module.css'

/**
 * 会话配置弹窗：标题、工作区、工作目录、成员与附件索引。
 * 修改工作目录后，下一条消息会重启运行时。
 */
export function SessionConfigDialog(props: {
  open: boolean
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onOpenChange: (open: boolean) => void
  onSaved: (session: SessionDetail) => void
}): ReactElement {
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('__none')
  const [workspaceDir, setWorkspaceDir] = useState('')
  const [agentIds, setAgentIds] = useState<string[]>([])
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.open && props.detail !== null) {
      setTitle(props.detail.title)
      setProjectId(props.detail.projectId ?? '__none')
      setWorkspaceDir(props.detail.workspaceDir ?? '')
      setAgentIds(props.detail.agentIds)
      setAttachments(
        props.detail.attachments.map((item) => ({
          name: item.name,
          path: item.path,
          kind: item.kind,
        })),
      )
      setError(null)
    }
  }, [props.open, props.detail])

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (props.detail === null) {
      return
    }
    if (title.trim() === '') {
      setError('请输入标题')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const result = await api.updateSession(props.detail.id, {
        title: title.trim(),
        projectId: projectId === '__none' ? null : projectId,
        workspaceDir:
          workspaceDir.trim() === ''
            ? isManagedWorkspace(props.detail.workspaceDir)
              ? props.detail.workspaceDir
              : null
            : workspaceDir.trim(),
        agentIds,
        attachments: attachments.filter((item) => item.name !== '' && item.path !== ''),
      })
      props.onSaved(result.session)
      toast.success('会话配置已保存，下一条消息会使用新目录')
      props.onOpenChange(false)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className={`wgt-SessionConfigDialog ${styles.content}`}>
        <DialogHeader>
          <DialogTitle>会话配置</DialogTitle>
          <DialogDescription>修改工作目录后，下一条消息会重启运行时。</DialogDescription>
        </DialogHeader>
        <form className={styles.form} onSubmit={(event) => void save(event)}>
          <div className={styles.field}>
            <Label htmlFor="config-title">标题</Label>
            <Input
              id="config-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={255}
            />
          </div>
          <div className={styles.field}>
            <Label>工作区</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">默认工作区</SelectItem>
                {props.projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name} · {project.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={styles.field}>
            <Label htmlFor="config-workspace">工作目录</Label>
            <Input
              id="config-workspace"
              value={workspaceDir}
              onChange={(event) => setWorkspaceDir(event.target.value)}
              placeholder="绝对路径"
              maxLength={1024}
            />
          </div>
          {props.agents.length > 0 && (
            <div className={styles.field}>
              <Label>Agents（成员）</Label>
              <div className={styles.agentsList}>
                {props.agents.map((agent) => (
                  <label key={agent.id} className={styles.agentRow}>
                    <Checkbox
                      checked={agentIds.includes(agent.id)}
                      onCheckedChange={(value) =>
                        setAgentIds((current) =>
                          value === true
                            ? [...current, agent.id]
                            : current.filter((id) => id !== agent.id),
                        )
                      }
                    />
                    {agent.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className={styles.field}>
            <div className={styles.attachmentHead}>
              <Label>附件索引</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setAttachments((rows) => [...rows, { name: '', path: '', kind: 'file' }])
                }
              >
                <Plus />
                添加
              </Button>
            </div>
            <p className={styles.attachmentHint}>
              只记录路径，不上传文件；当前版本附件不会自动进入对话上下文。
            </p>
            {attachments.map((row, index) => (
              <div key={index} className={styles.attachmentRow}>
                <Input
                  className={styles.attachmentName}
                  value={row.name}
                  placeholder="名称"
                  onChange={(event) =>
                    setAttachments((rows) =>
                      rows.map((item, i) =>
                        i === index ? { ...item, name: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  className={styles.attachmentPath}
                  value={row.path}
                  placeholder="文件路径或 URL"
                  onChange={(event) =>
                    setAttachments((rows) =>
                      rows.map((item, i) =>
                        i === index ? { ...item, path: event.target.value } : item,
                      ),
                    )
                  }
                />
                <Select
                  value={row.kind}
                  onValueChange={(kind: AttachmentDraft['kind']) =>
                    setAttachments((rows) =>
                      rows.map((item, i) => (i === index ? { ...item, kind } : item)),
                    )
                  }
                >
                  <SelectTrigger className={styles.attachmentKind}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(KIND_LABELS) as AttachmentDraft['kind'][]).map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {KIND_LABELS[kind]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="移除附件"
                  onClick={() => setAttachments((rows) => rows.filter((_, i) => i !== index))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>

          {error !== null && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
