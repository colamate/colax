/**
 * @name SessionConfigDialog.tsx
 * @description 会话配置弹窗：标题、工作区、工作目录、成员与附件索引。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { FolderOpen, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { Checkbox } from '@widget/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@widget/ui/select'
import { api } from '@widget/api/api'
import { describe } from '@widget/lib/describe-error'
import type { AgentItem } from '@widget/api/interface/assets'
import type { ProjectItem } from '@widget/api/interface/projects'
import type { SessionDetail } from '@widget/api/interface/sessions'
import { KIND_LABELS } from '@pages/sessions/lib/ui-text'
import {
  NO_PROJECT_VALUE,
  resolveSessionWorkspaceDir,
  workspaceDirForProject,
} from '@pages/sessions/lib/workspace'
import type { AttachmentDraft } from '@pages/sessions/interface/types'
import { DirectoryPickerDialog } from '@pages/sessions/components/dialogs/DirectoryPickerDialog'
import styles from '@pages/sessions/components/dialogs/SessionConfigDialog.module.css'

/**
 * 会话配置弹窗：标题、工作区、工作目录、成员与附件索引。
 * 切换工作区会同步工作目录；修改工作目录后，下一条消息会重启运行时。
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
  const [projectId, setProjectId] = useState(NO_PROJECT_VALUE)
  const [workspaceDir, setWorkspaceDir] = useState('')
  const [agentIds, setAgentIds] = useState<string[]>([])
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (props.open && props.detail !== null) {
      setTitle(props.detail.title)
      setProjectId(props.detail.projectId ?? NO_PROJECT_VALUE)
      setWorkspaceDir(props.detail.workspaceDir ?? '')
      setAgentIds(props.detail.agentIds)
      setAttachments(
        props.detail.attachments.map((item) => ({
          name: item.name,
          path: item.path,
          kind: item.kind,
        })),
      )
      setPickerOpen(false)
      setError(null)
    }
  }, [props.open, props.detail])

  const changeProject = (next: string): void => {
    setProjectId(next)
    setWorkspaceDir(workspaceDirForProject(next, props.projects))
  }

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
        projectId: projectId === NO_PROJECT_VALUE ? null : projectId,
        workspaceDir: resolveSessionWorkspaceDir(workspaceDir, projectId, props.projects),
        agentIds,
        attachments: attachments.filter((item) => item.name !== '' && item.path !== ''),
      })
      props.onSaved(result.session)
      toast.success('会话配置已保存，下一条消息将使用新目录')
      props.onOpenChange(false)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog open={props.open} onOpenChange={props.onOpenChange}>
        <DialogContent
          className={`wgt-SessionConfigDialog ${styles.content}`}
          data-testid="session-config-dialog"
        >
          <DialogHeader>
            <DialogTitle>会话配置</DialogTitle>
            <DialogDescription>
              工作目录是助手执行命令、读写文件与右侧工作台使用的实际目录；切换工作区会同步更新，也可手动修改或重新选择。
            </DialogDescription>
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
              <Select value={projectId} onValueChange={(value) => changeProject(String(value))}>
                <SelectTrigger data-testid="config-project">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PROJECT_VALUE}>默认工作区</SelectItem>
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
              <div className={styles.pathRow}>
                <Input
                  id="config-workspace"
                  className={styles.pathInput}
                  value={workspaceDir}
                  onChange={(event) => setWorkspaceDir(event.target.value)}
                  placeholder="留空跟随所选工作区；默认使用服务端托管目录"
                  maxLength={1024}
                />
                <Button
                  type="button"
                  variant="outline"
                  data-testid="config-workspace-picker"
                  onClick={() => setPickerOpen(true)}
                >
                  <FolderOpen />
                  选择目录
                </Button>
              </div>
              <p className={styles.hint}>
                修改后从下一条消息开始生效；留空时跟随所选工作区，未选择工作区则使用服务端托管目录。
              </p>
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
            <DialogFooter className={styles.footer}>
              <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" data-testid="config-save" disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <DirectoryPickerDialog
        open={pickerOpen}
        initialPath={workspaceDir.trim() === '' ? undefined : workspaceDir.trim()}
        onOpenChange={setPickerOpen}
        onSelect={(selected) => {
          setWorkspaceDir(selected)
          setPickerOpen(false)
          setError(null)
        }}
      />
    </>
  )
}
