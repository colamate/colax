import {
  Alert,
  App as AntdApp,
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd'
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  MoreOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react'

import {
  api,
  type AgentItem,
  type ChatMessage,
  type ProjectItem,
  type SessionDetail,
  type SessionItem,
} from '../../widgets/apis/client'
import { describe } from '../../widgets/libs/describe-error'
import styles from './Sessions.module.css'

type StatusFilter = 'all' | 'active' | 'archived'

interface DraftValues {
  title: string
  projectId?: string
  workspaceDir?: string
  agentIds?: string[]
}

interface AttachmentDraft {
  name: string
  path: string
  kind: 'file' | 'image' | 'link'
}

const KIND_LABELS: Record<AttachmentDraft['kind'], string> = {
  file: '文件',
  image: '图片',
  link: '链接',
}

const SUGGESTIONS = ['你好，介绍一下你自己', '帮我梳理这个项目的结构', '给我一个今天的工作计划']

function timeLabel(value: string): string {
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function Sessions(): ReactElement {
  const { message, modal } = AntdApp.useApp()
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [activity, setActivity] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [configOpen, setConfigOpen] = useState(false)
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const [createForm] = Form.useForm<DraftValues>()
  const scrollRef = useRef<HTMLDivElement>(null)
  const selectSeq = useRef(0)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const listener = (event: MediaQueryListEvent): void => setMobile(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [sessionResult, projectResult, agentResult] = await Promise.all([
        api.listSessions(filter === 'all' ? undefined : filter),
        api.listProjects(),
        api.listAgents(),
      ])
      setSessions(sessionResult.sessions)
      setProjects(projectResult.projects)
      setAgents(agentResult.agents)
      setSelectedId((current) => {
        if (current !== null && sessionResult.sessions.some((item) => item.id === current)) {
          return current
        }
        return sessionResult.sessions[0]?.id ?? null
      })
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null)
      setMessages([])
      return
    }
    const token = ++selectSeq.current
    setHistoryLoading(true)
    setError(null)
    Promise.all([api.getSession(selectedId), api.listChatMessages(selectedId)])
      .then(([sessionResult, history]) => {
        if (token !== selectSeq.current) {
          return
        }
        setDetail(sessionResult.session)
        setMessages(history.messages)
      })
      .catch((caught: unknown) => {
        if (token === selectSeq.current) {
          setError(describe(caught))
        }
      })
      .finally(() => {
        if (token === selectSeq.current) {
          setHistoryLoading(false)
        }
      })
  }, [selectedId])

  useEffect(() => {
    const node = scrollRef.current
    if (node !== null) {
      node.scrollTop = node.scrollHeight
    }
  }, [messages, streaming, activity])

  const projectName = useMemo(() => {
    const map = new Map(projects.map((project) => [project.id, project.name]))
    return (id: string | null): string => (id === null ? '未归项目' : (map.get(id) ?? '已删除项目'))
  }, [projects])

  const selected = sessions.find((item) => item.id === selectedId) ?? null

  const send = async (textOverride?: string): Promise<void> => {
    const text = (textOverride ?? draft).trim()
    if (text === '' || streaming || selectedId === null) {
      return
    }
    setDraft('')
    setError(null)
    setStreaming(true)
    setActivity('正在启动模型…')
    setMessages((current) => [
      ...current,
      { id: -Date.now(), role: 'user', text, createdAt: new Date().toISOString() },
    ])
    try {
      await api.streamChatMessage(selectedId, text, (frame) => {
        if (frame.type === 'status') {
          setActivity(
            frame.status === 'starting'
              ? '正在启动模型…'
              : frame.status === 'running'
                ? '模型正在回复…'
                : null,
          )
        } else if (frame.type === 'assistant') {
          setMessages((current) => [
            ...current,
            {
              id: -Date.now() - Math.random(),
              role: 'assistant',
              text: frame.text,
              createdAt: new Date().toISOString(),
            },
          ])
        } else if (frame.type === 'tool') {
          setActivity(`正在调用工具 ${frame.name}…`)
        } else if (frame.type === 'error') {
          setError(frame.message)
          setStreaming(false)
          setActivity(null)
        } else if (frame.type === 'done') {
          setStreaming(false)
          setActivity(null)
        }
      })
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setStreaming(false)
      setActivity(null)
      void load()
      if (selectedId !== null) {
        void api
          .getSession(selectedId)
          .then((result) => setDetail(result.session))
          .catch(() => undefined)
      }
    }
  }

  const create = async (values: DraftValues): Promise<void> => {
    try {
      const result = await api.createSession({
        ...values,
        workspaceDir: values.workspaceDir === '' ? undefined : values.workspaceDir,
      })
      setCreating(false)
      createForm.resetFields()
      message.success('会话已创建')
      await load()
      setSelectedId(result.session.id)
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const toggleArchive = async (): Promise<void> => {
    if (selected === null) {
      return
    }
    try {
      const next = selected.status === 'active' ? 'archived' : 'active'
      await api.updateSession(selected.id, { status: next })
      message.success(next === 'archived' ? '已归档' : '已恢复')
      await load()
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const remove = async (): Promise<void> => {
    if (selectedId === null) {
      return
    }
    modal.confirm({
      title: '删除这个会话？',
      content: '聊天记录与附件索引会被删除，磁盘上的文件不会受影响。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.deleteSession(selectedId)
          setSelectedId(null)
          await load()
          message.success('会话已删除')
        } catch (caught) {
          message.error(describe(caught))
        }
      },
    })
  }

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  }

  const showList = !mobile || selectedId === null

  return (
    <div>
      <div className="page-toolbar">
        <span className="page-hint">共 {sessions.length} 个会话</span>
        <Space wrap>
          <Segmented<StatusFilter>
            value={filter}
            onChange={setFilter}
            options={[
              { label: '全部', value: 'all' },
              { label: '进行中', value: 'active' },
              { label: '已归档', value: 'archived' },
            ]}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            新建会话
          </Button>
        </Space>
      </div>

      {error !== null && (
        <Alert
          type="error"
          showIcon
          message={error}
          closable
          onClose={() => setError(null)}
          style={{ marginBottom: 12 }}
        />
      )}

      <div className={mobile ? styles.shellMobile : styles.shell}>
        {showList && (
          <aside className={styles.list}>
            <div className={styles.listHead}>
              <span>会话</span>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {sessions.length}
              </Typography.Text>
            </div>
            <div className={styles.listBody}>
              {sessions.length === 0 && (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="还没有会话"
                  style={{ marginTop: 40 }}
                />
              )}
              {sessions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={
                    item.id === selectedId
                      ? `${styles.sessionItem} ${styles.sessionActive}`
                      : styles.sessionItem
                  }
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className={styles.sessionTop}>
                    <span className={styles.sessionTitle}>{item.title}</span>
                    <span className={styles.sessionTime}>{timeLabel(item.updatedAt)}</span>
                  </div>
                  <div className={styles.sessionMeta}>
                    <Tag
                      color={item.status === 'active' ? 'success' : 'default'}
                      variant="filled"
                      bordered={false}
                    >
                      {item.status === 'active' ? '进行中' : '已归档'}
                    </Tag>
                    <span className={styles.sessionProject}>{projectName(item.projectId)}</span>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        )}

        {(!mobile || selectedId !== null) && (
          <section className={styles.chat}>
            {selected === null ? (
              <div className={styles.chatEmpty}>
                <Empty description="选择一个会话，或新建一个开始聊天。" />
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
                  新建会话
                </Button>
              </div>
            ) : (
              <>
                <header className={styles.chatHead}>
                  {mobile && (
                    <Button
                      type="text"
                      icon={<ArrowLeftOutlined />}
                      aria-label="返回会话列表"
                      onClick={() => setSelectedId(null)}
                    />
                  )}
                  <div className={styles.chatTitleGroup}>
                    <Typography.Text strong className={styles.chatTitle}>
                      {selected.title}
                    </Typography.Text>
                    <span className={styles.chatMeta}>
                      {projectName(selected.projectId)}
                      {selected.workspaceDir === null ? '' : ` · ${selected.workspaceDir}`}
                    </span>
                  </div>
                  <Space size={2}>
                    <Button
                      type="text"
                      icon={<SettingOutlined />}
                      aria-label="会话配置"
                      onClick={() => setConfigOpen(true)}
                    />
                    <Dropdown
                      menu={{
                        items: [
                          {
                            key: 'archive',
                            label: selected.status === 'active' ? '归档会话' : '恢复会话',
                          },
                          { key: 'delete', label: '删除会话', danger: true },
                        ],
                        onClick: ({ key }) => {
                          if (key === 'delete') {
                            void remove()
                          } else {
                            void toggleArchive()
                          }
                        },
                      }}
                    >
                      <Button type="text" icon={<MoreOutlined />} aria-label="更多操作" />
                    </Dropdown>
                  </Space>
                </header>

                <div className={styles.messages} ref={scrollRef}>
                  {historyLoading && messages.length === 0 ? (
                    <div className={styles.center}>
                      <Spin />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className={styles.welcome}>
                      <Avatar size={44} className={styles.aiAvatar}>
                        AI
                      </Avatar>
                      <Typography.Title level={4} style={{ margin: '12px 0 4px' }}>
                        开始和 {selected.title} 对话
                      </Typography.Title>
                      <p className={styles.welcomeText}>
                        消息由 DeepSeek Harness 运行时生成，目录使用会话配置的工作区。
                      </p>
                      <div className={styles.suggestions}>
                        {SUGGESTIONS.map((item) => (
                          <button
                            key={item}
                            type="button"
                            className={styles.suggestion}
                            onClick={() => void send(item)}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((item) => (
                      <div
                        key={item.id}
                        className={
                          item.role === 'user'
                            ? `${styles.messageRow} ${styles.userRow}`
                            : styles.messageRow
                        }
                      >
                        {item.role === 'assistant' && (
                          <Avatar size={28} className={styles.aiAvatar}>
                            AI
                          </Avatar>
                        )}
                        <div
                          className={
                            item.role === 'user'
                              ? `${styles.bubble} ${styles.userBubble}`
                              : styles.bubble
                          }
                        >
                          {item.text}
                        </div>
                      </div>
                    ))
                  )}
                  {streaming && (
                    <div className={styles.messageRow}>
                      <Avatar size={28} className={styles.aiAvatar}>
                        AI
                      </Avatar>
                      <div className={styles.thinking}>
                        <span className={styles.dot} />
                        <span className={styles.dot} />
                        <span className={styles.dot} />
                        <span>{activity ?? '正在回复…'}</span>
                      </div>
                    </div>
                  )}
                </div>

                <footer className={styles.composer}>
                  <Input.TextArea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={onComposerKey}
                    placeholder="输入消息，Enter 发送，Shift+Enter 换行"
                    autoSize={{ minRows: 1, maxRows: 5 }}
                    disabled={streaming}
                    aria-label="消息输入框"
                  />
                  <Button
                    type="primary"
                    shape="circle"
                    icon={<SendOutlined />}
                    aria-label="发送"
                    disabled={draft.trim() === '' || streaming}
                    loading={streaming}
                    onClick={() => void send()}
                  />
                </footer>
              </>
            )}
          </section>
        )}
      </div>

      <Modal
        title="新建会话"
        open={creating}
        okText="创建"
        cancelText="取消"
        width={560}
        onCancel={() => setCreating(false)}
        onOk={() => createForm.submit()}
        destroyOnHidden
      >
        <Form<DraftValues>
          form={createForm}
          layout="vertical"
          onFinish={(values) => void create(values)}
          onValuesChange={(changed: Partial<DraftValues>) => {
            if (changed.projectId !== undefined) {
              const project = projects.find((item) => item.id === changed.projectId)
              createForm.setFieldValue('workspaceDir', project?.path ?? '')
            }
          }}
        >
          <Form.Item label="标题" name="title" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="例如：产品需求整理" maxLength={255} />
          </Form.Item>
          <Form.Item label="项目" name="projectId">
            <Select
              allowClear
              placeholder="可选，选择后自动带出目录"
              options={projects.map((project) => ({
                value: project.id,
                label: `${project.name} · ${project.path}`,
              }))}
            />
          </Form.Item>
          <Form.Item label="工作目录" name="workspaceDir">
            <Input placeholder="绝对路径，例如 /Users/you/project" maxLength={1024} />
          </Form.Item>
          <Form.Item label="Agents（成员）" name="agentIds">
            <Select
              mode="multiple"
              allowClear
              placeholder="选择参与该会话的成员"
              options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <SessionConfigDrawer
        open={configOpen}
        detail={detail}
        projects={projects}
        agents={agents}
        onClose={() => setConfigOpen(false)}
        onSaved={(session) => {
          setDetail(session)
          void load()
        }}
      />
    </div>
  )
}

function SessionConfigDrawer(props: {
  open: boolean
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onClose: () => void
  onSaved: (session: SessionDetail) => void
}): ReactElement {
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<DraftValues>()
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (props.detail === null) {
      return
    }
    form.setFieldsValue({
      title: props.detail.title,
      projectId: props.detail.projectId ?? undefined,
      workspaceDir: props.detail.workspaceDir ?? '',
      agentIds: props.detail.agentIds,
    })
    setAttachments(
      props.detail.attachments.map((item) => ({
        name: item.name,
        path: item.path,
        kind: item.kind,
      })),
    )
  }, [props.detail, form])

  const save = async (values: DraftValues): Promise<void> => {
    if (props.detail === null) {
      return
    }
    setSaving(true)
    try {
      const result = await api.updateSession(props.detail.id, {
        title: values.title,
        projectId: values.projectId ?? null,
        workspaceDir: values.workspaceDir === '' ? null : values.workspaceDir,
        agentIds: values.agentIds ?? [],
        attachments: attachments.filter((item) => item.name !== '' && item.path !== ''),
      })
      props.onSaved(result.session)
      message.success('会话配置已保存，下一条消息会使用新目录')
      props.onClose()
    } catch (caught) {
      message.error(describe(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      title="会话配置"
      open={props.open}
      onClose={props.onClose}
      size={mobileDrawerSize()}
      extra={
        <Button type="primary" loading={saving} onClick={() => form.submit()}>
          保存
        </Button>
      }
    >
      <Form<DraftValues> form={form} layout="vertical" onFinish={(values) => void save(values)}>
        <Form.Item label="标题" name="title" rules={[{ required: true, message: '请输入标题' }]}>
          <Input maxLength={255} />
        </Form.Item>
        <Form.Item label="项目" name="projectId">
          <Select
            allowClear
            placeholder="未归项目"
            options={props.projects.map((project) => ({
              value: project.id,
              label: `${project.name} · ${project.path}`,
            }))}
          />
        </Form.Item>
        <Form.Item
          label="工作目录"
          name="workspaceDir"
          extra="Harness 运行时使用该目录；修改后下一条消息会重启运行时。"
        >
          <Input placeholder="绝对路径" maxLength={1024} />
        </Form.Item>
        <Form.Item label="Agents（成员）" name="agentIds">
          <Select
            mode="multiple"
            allowClear
            options={props.agents.map((agent) => ({ value: agent.id, label: agent.name }))}
          />
        </Form.Item>
      </Form>

      <div className={styles.attachmentHead}>
        <span>附件索引</span>
        <Button
          size="small"
          type="text"
          icon={<PlusOutlined />}
          onClick={() => setAttachments((rows) => [...rows, { name: '', path: '', kind: 'file' }])}
        >
          添加
        </Button>
      </div>
      <p className={styles.hint}>只记录路径，不上传文件；当前版本附件不会自动进入对话上下文。</p>
      {attachments.map((row, index) => (
        <div className={styles.attachmentRow} key={index}>
          <Input
            className={styles.nameInput}
            value={row.name}
            placeholder="名称"
            onChange={(event) =>
              setAttachments((rows) =>
                rows.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)),
              )
            }
          />
          <Input
            className={styles.pathInput}
            value={row.path}
            placeholder="文件路径或 URL"
            onChange={(event) =>
              setAttachments((rows) =>
                rows.map((item, i) => (i === index ? { ...item, path: event.target.value } : item)),
              )
            }
          />
          <Select
            value={row.kind}
            style={{ width: 76 }}
            onChange={(kind: AttachmentDraft['kind']) =>
              setAttachments((rows) =>
                rows.map((item, i) => (i === index ? { ...item, kind } : item)),
              )
            }
            options={(Object.keys(KIND_LABELS) as AttachmentDraft['kind'][]).map((kind) => ({
              value: kind,
              label: KIND_LABELS[kind],
            }))}
          />
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label="移除附件"
            onClick={() => setAttachments((rows) => rows.filter((_, i) => i !== index))}
          />
        </div>
      ))}
    </Drawer>
  )
}

function mobileDrawerSize(): number {
  return window.matchMedia('(max-width: 767px)').matches ? window.innerWidth : 430
}
