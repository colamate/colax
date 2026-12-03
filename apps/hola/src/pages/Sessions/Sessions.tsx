/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import {
  Alert,
  App as AntdApp,
  Avatar,
  Button,
  Checkbox,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Popover,
  Segmented,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  ApiOutlined,
  AppstoreOutlined,
  CopyOutlined,
  DeleteOutlined,
  FolderAddOutlined,
  FolderOutlined,
  LaptopOutlined,
  MenuOutlined,
  MessageOutlined,
  MoreOutlined,
  PlusOutlined,
  ReloadOutlined,
  RobotOutlined,
  SendOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons'
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react'

import { Brand } from '../../widgets/components/Brand/Brand'
import {
  api,
  type AgentItem,
  type AuthState,
  type ChatMessage,
  type MeResponse,
  type ProjectItem,
  type SessionDetail,
  type SessionItem,
} from '../../widgets/apis/client'
import {
  readSessionView,
  writeSessionView,
  type Preferences,
  type SessionView,
} from '../../widgets/constants/preferences'
import { describe } from '../../widgets/libs/describe-error'
import { groupSessions } from '../../widgets/libs/session-groups'
import { SettingsDrawer, type SettingsTab } from './SettingsDrawer'
import styles from './Sessions.module.css'

const Assets = lazy(() => import('../Assets/Assets').then((module) => ({ default: module.Assets })))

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

interface ProjectValues {
  name: string
  path: string
  description?: string
}

const KIND_LABELS: Record<AttachmentDraft['kind'], string> = {
  file: '文件',
  image: '图片',
  link: '链接',
}

const SUGGESTIONS = ['你好，介绍一下你自己', '帮我梳理这个项目的结构', '给我一个今天的工作计划']

const AI_PRODUCTS = [
  { name: '桌面 AI 助手', description: '在桌面端随时唤起，读取当前窗口与文件上下文。' },
  { name: 'AI 网络助手', description: '浏览网页时解释页面、提炼要点并生成操作建议。' },
  { name: 'AI 搜索', description: '聚合多来源检索并给出带引用的答案。' },
]

function timeLabel(value: string): string {
  const date = new Date(value)
  const today = new Date()
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  return date.toLocaleString('zh-CN', {
    ...(sameDay ? {} : { month: '2-digit', day: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Hola 首页工作台：左侧会话/功能管理，中间对话，右侧属性。
 * 同时负责会话切换、流式回复、批量删除与设置抽屉的编排。
 */
export function Sessions(props: {
  auth: AuthState
  account: MeResponse | null
  booting: boolean
  busy: boolean
  error: string | null
  preferences: Preferences
  onDismissError(): void
  onPreferencesChange(next: Preferences): void
  onSignOut(): void
}): ReactElement {
  const { message, modal } = AntdApp.useApp()
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [view, setView] = useState<SessionView>(() => readSessionView())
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
  const [selectMode, setSelectMode] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(() => new Set())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account')
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [projectOpen, setProjectOpen] = useState(false)
  const [aiProductsOpen, setAiProductsOpen] = useState(false)
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const [createForm] = Form.useForm<DraftValues>()
  const [projectForm] = Form.useForm<ProjectValues>()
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
        api.listSessions(),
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
  }, [])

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

  useEffect(() => {
    setChecked((current) => {
      const existing = new Set(sessions.map((item) => item.id))
      const next = new Set([...current].filter((id) => existing.has(id)))
      return next.size === current.size ? current : next
    })
  }, [sessions])

  const groups = useMemo(() => groupSessions(sessions, projects, view), [sessions, projects, view])
  const selected = sessions.find((item) => item.id === selectedId) ?? null
  const projectName = useMemo(() => {
    const map = new Map(projects.map((project) => [project.id, project.name]))
    return (id: string | null): string => (id === null ? '未归项目' : (map.get(id) ?? '已删除项目'))
  }, [projects])

  const changeView = (next: SessionView): void => {
    setView(next)
    writeSessionView(next)
  }

  const openSettings = (tab: SettingsTab): void => {
    setSettingsTab(tab)
    setSettingsOpen(true)
    setSidebarOpen(false)
  }

  const newChat = async (project?: ProjectItem | null): Promise<void> => {
    try {
      const result = await api.createSession({
        title: '新对话',
        projectId: project?.id ?? null,
        workspaceDir: project?.path ?? null,
      })
      setCreating(false)
      createForm.resetFields()
      await load()
      setSelectedId(result.session.id)
      setSidebarOpen(false)
    } catch (caught) {
      message.error(describe(caught))
    }
  }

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
        workspaceDir:
          values.workspaceDir === undefined || values.workspaceDir === ''
            ? null
            : values.workspaceDir,
      })
      setCreating(false)
      createForm.resetFields()
      await load()
      setSelectedId(result.session.id)
      message.success('会话已创建')
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const createProject = async (values: ProjectValues): Promise<void> => {
    try {
      await api.createProject({
        name: values.name,
        path: values.path,
        description: values.description,
      })
      setProjectOpen(false)
      projectForm.resetFields()
      changeView('project')
      await load()
      message.success('项目已创建')
    } catch (caught) {
      message.error(describe(caught))
    }
  }

  const toggleCheck = (id: string, on?: boolean): void => {
    setChecked((current) => {
      const next = new Set(current)
      const shouldCheck = on ?? !next.has(id)
      if (shouldCheck) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }

  const confirmDelete = (ids: readonly string[]): void => {
    if (ids.length === 0) {
      return
    }
    modal.confirm({
      title: ids.length === 1 ? '删除这个会话？' : `删除选中的 ${ids.length} 个会话？`,
      content: '会话目录与数据库记录都会被删除；数据库采用软删除，便于后续审计。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.deleteSessions(ids)
          if (selectedId !== null && ids.includes(selectedId)) {
            setSelectedId(null)
          }
          setChecked(new Set())
          setSelectMode(false)
          await load()
          setDetail(null)
          message.success('会话已删除')
        } catch (caught) {
          message.error(describe(caught))
        }
      },
    })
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

  const copyId = async (): Promise<void> => {
    if (selected === null) {
      return
    }
    try {
      await navigator.clipboard.writeText(selected.id)
      message.success('会话 ID 已复制')
    } catch {
      message.error('复制失败，请手动选择文本')
    }
  }

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  }

  const pickSession = (id: string): void => {
    if (selectMode) {
      toggleCheck(id)
      return
    }
    setSelectedId(id)
    setSidebarOpen(false)
  }

  const sidebar = (
    <Sidebar
      accountName={props.account?.user.displayName ?? 'Hola 用户'}
      email={props.auth.email}
      sessions={sessions}
      groups={groups}
      view={view}
      selectedId={selectedId}
      projectName={projectName}
      loading={loading}
      selectMode={selectMode}
      checked={checked}
      viewMenuOpen={viewMenuOpen}
      onViewMenuOpen={setViewMenuOpen}
      onViewChange={changeView}
      onNewChat={() => void newChat()}
      onSelect={pickSession}
      onCheck={toggleCheck}
      onToggleSelectMode={() => {
        setSelectMode((current) => !current)
        setChecked(new Set())
        setViewMenuOpen(false)
      }}
      onSelectAll={() =>
        setChecked((current) =>
          current.size === sessions.length ? new Set() : new Set(sessions.map((item) => item.id)),
        )
      }
      onNewChatInProject={(projectId) => {
        const project = projects.find((item) => item.id === projectId)
        if (project !== undefined) {
          void newChat(project)
        }
      }}
      onDeleteChecked={() => confirmDelete([...checked])}
      onCreateProject={() => {
        setViewMenuOpen(false)
        setProjectOpen(true)
      }}
      onOpenAiProducts={() => {
        setAiProductsOpen(true)
        setSidebarOpen(false)
      }}
      onOpenSettings={() => openSettings('account')}
      onOpenAccount={() => openSettings('account')}
      onRefresh={() => void load()}
    />
  )

  return (
    <div className={styles.app}>
      {mobile ? (
        <Drawer
          placement="left"
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          size={Math.min(320, window.innerWidth)}
          styles={{ body: { padding: 0 } }}
          closable={false}
        >
          {sidebar}
        </Drawer>
      ) : (
        <aside className={styles.sidebarWrap}>{sidebar}</aside>
      )}

      <main className={styles.main}>
        <header className={styles.mainHeader}>
          <Space size={8} className={styles.headerLeft}>
            {mobile && (
              <Button
                type="text"
                icon={<MenuOutlined />}
                aria-label="打开会话列表"
                onClick={() => setSidebarOpen(true)}
              />
            )}
            <div className={styles.headerTitleGroup}>
              <Typography.Text strong className={styles.headerTitle}>
                {selected?.title ?? 'Hola'}
              </Typography.Text>
              <span className={styles.headerSessionId}>
                {selected === null ? '选择或新建一个会话' : selected.id}
              </span>
            </div>
          </Space>
          <Space size={4}>
            <span className={styles.statusDotWrap}>
              <span
                className={styles.statusDot}
                style={{ background: props.booting ? '#ff9f0a' : '#34c759' }}
              />
              {props.booting ? '连接中' : '已连接'}
            </span>
            {selected !== null && (
              <Tooltip title="会话配置">
                <Button
                  type="text"
                  icon={<SettingOutlined />}
                  aria-label="会话配置"
                  onClick={() => setConfigOpen(true)}
                />
              </Tooltip>
            )}
            <Tooltip title="会话属性">
              <Button
                type="text"
                icon={<AppstoreOutlined />}
                aria-label="会话属性"
                className={styles.desktopHidden}
                onClick={() => setInspectorOpen(true)}
              />
            </Tooltip>
            <Dropdown
              menu={{
                items: [
                  { key: 'settings', label: '设置' },
                  {
                    key: 'archive',
                    label: selected?.status === 'active' ? '归档会话' : '恢复会话',
                  },
                  { key: 'copy', label: '复制会话 ID' },
                  { key: 'delete', label: '删除会话', danger: true },
                ],
                onClick: ({ key }) => {
                  if (key === 'settings') openSettings('account')
                  else if (key === 'archive') void toggleArchive()
                  else if (key === 'copy') void copyId()
                  else if (key === 'delete' && selected !== null) confirmDelete([selected.id])
                },
              }}
            >
              <Button type="text" icon={<MoreOutlined />} aria-label="更多操作" />
            </Dropdown>
          </Space>
        </header>

        {(error ?? props.error) !== null && (
          <Alert
            type="error"
            showIcon
            message={error ?? props.error}
            closable
            onClose={() => {
              setError(null)
              props.onDismissError()
            }}
            className={styles.alert}
          />
        )}

        {selected === null ? (
          <div className={styles.welcome}>
            <div className={styles.welcomeLogo}>
              <Brand />
            </div>
            <Typography.Title level={3} style={{ margin: '12px 0 6px' }}>
              开始新的对话
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 20 }}>
              选择左侧的历史会话，或创建一个新的会话。
            </Typography.Paragraph>
            <Space wrap>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
                新对话
              </Button>
              <Button icon={<PlusOutlined />} onClick={() => void newChat()}>
                使用默认目录
              </Button>
            </Space>
          </div>
        ) : (
          <>
            <div className={styles.messages} ref={scrollRef}>
              {historyLoading && messages.length === 0 ? (
                <div className={styles.center}>
                  <Spin />
                </div>
              ) : messages.length === 0 ? (
                <div className={styles.chatWelcome}>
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
                        ? `${styles.messageRow} ${styles.messageUserRow}`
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
                autoSize={{ minRows: 1, maxRows: 6 }}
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
      </main>

      {!mobile && (
        <aside className={styles.inspectorWrap}>
          <Inspector
            session={selected}
            detail={detail}
            projects={projects}
            agents={agents}
            onConfig={() => setConfigOpen(true)}
            onArchive={() => void toggleArchive()}
            onDelete={() => selected !== null && confirmDelete([selected.id])}
            onCopy={() => void copyId()}
            onNewChat={() => void newChat()}
          />
        </aside>
      )}

      <Drawer
        title="会话属性"
        placement="right"
        open={inspectorOpen}
        size={Math.min(340, window.innerWidth)}
        onClose={() => setInspectorOpen(false)}
        styles={{ body: { padding: 0 } }}
      >
        <Inspector
          session={selected}
          detail={detail}
          projects={projects}
          agents={agents}
          onConfig={() => {
            setInspectorOpen(false)
            setConfigOpen(true)
          }}
          onArchive={() => void toggleArchive()}
          onDelete={() => selected !== null && confirmDelete([selected.id])}
          onCopy={() => void copyId()}
          onNewChat={() => {
            setInspectorOpen(false)
            void newChat()
          }}
        />
      </Drawer>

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
          <Form.Item label="工作目录" name="workspaceDir" extra="留空时使用会话专属目录。">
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

      <Modal
        title="新建项目"
        open={projectOpen}
        okText="创建"
        cancelText="取消"
        width={520}
        onCancel={() => setProjectOpen(false)}
        onOk={() => projectForm.submit()}
        destroyOnHidden
      >
        <Form<ProjectValues>
          form={projectForm}
          layout="vertical"
          onFinish={(values) => void createProject(values)}
        >
          <Form.Item
            label="项目名称"
            name="name"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input maxLength={128} placeholder="例如：Colax" />
          </Form.Item>
          <Form.Item
            label="文件目录"
            name="path"
            rules={[{ required: true, message: '请输入绝对路径' }]}
          >
            <Input placeholder="/Users/you/project" maxLength={700} />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input maxLength={255} placeholder="可选" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="AI 产品"
        open={aiProductsOpen}
        footer={null}
        onCancel={() => setAiProductsOpen(false)}
        width={560}
      >
        <Typography.Paragraph type="secondary">
          这些产品入口正在规划中，当前版本先专注对话体验。
        </Typography.Paragraph>
        <Space orientation="vertical" size={10} style={{ width: '100%' }}>
          {AI_PRODUCTS.map((item) => (
            <div key={item.name} className={styles.productRow}>
              <Avatar shape="square" icon={<RobotOutlined />} />
              <div className={styles.productText}>
                <Typography.Text strong>{item.name}</Typography.Text>
                <Typography.Text type="secondary">{item.description}</Typography.Text>
              </div>
              <Tag variant="filled">敬请期待</Tag>
            </div>
          ))}
        </Space>
      </Modal>

      <SettingsDrawer
        open={settingsOpen}
        tab={settingsTab}
        account={props.account?.user ?? null}
        email={props.auth.email}
        preferences={props.preferences}
        onTabChange={setSettingsTab}
        onClose={() => setSettingsOpen(false)}
        onPreferencesChange={props.onPreferencesChange}
        onOpenAssets={() => {
          setSettingsOpen(false)
          setAssetsOpen(true)
        }}
        onSignOut={() => {
          setSettingsOpen(false)
          props.onSignOut()
        }}
      />

      <Drawer
        title="扩展管理"
        open={assetsOpen}
        size={Math.min(1100, window.innerWidth)}
        onClose={() => setAssetsOpen(false)}
        styles={{ body: { padding: 20 } }}
      >
        <Suspense fallback={<Spin style={{ display: 'block', margin: '80px auto' }} />}>
          {assetsOpen && <Assets />}
        </Suspense>
      </Drawer>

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

function Sidebar(props: {
  accountName: string
  email: string
  sessions: SessionItem[]
  groups: ReturnType<typeof groupSessions>
  view: SessionView
  selectedId: string | null
  projectName: (id: string | null) => string
  loading: boolean
  selectMode: boolean
  checked: Set<string>
  viewMenuOpen: boolean
  onViewMenuOpen(open: boolean): void
  onViewChange(view: SessionView): void
  onNewChat(): void
  onSelect(id: string): void
  onCheck(id: string, on?: boolean): void
  onToggleSelectMode(): void
  onSelectAll(): void
  onNewChatInProject(projectId: string): void
  onDeleteChecked(): void
  onCreateProject(): void
  onOpenAiProducts(): void
  onOpenSettings(): void
  onOpenAccount(): void
  onRefresh(): void
}): ReactElement {
  const menu = (
    <div className={styles.viewMenu}>
      <div className={styles.viewMenuLabel}>会话展示</div>
      <Segmented<SessionView>
        block
        value={props.view}
        onChange={props.onViewChange}
        options={[
          { label: '会话平铺', value: 'flat' },
          { label: '项目管理', value: 'project' },
        ]}
      />
      <Button block icon={<FolderAddOutlined />} onClick={props.onCreateProject}>
        新建项目
      </Button>
      <Button
        block
        danger
        icon={<DeleteOutlined />}
        onClick={props.onToggleSelectMode}
        disabled={props.sessions.length === 0}
      >
        {props.selectMode ? '退出批量管理' : '批量删除会话'}
      </Button>
    </div>
  )

  return (
    <div className={styles.sidebar}>
      <div className={styles.brandRow}>
        <span className={styles.logoMark}>H</span>
        <Brand />
        <Tag className={styles.betaTag} variant="filled">
          Beta
        </Tag>
      </div>

      <Button
        type="primary"
        block
        icon={<PlusOutlined />}
        className={styles.newChat}
        onClick={props.onNewChat}
      >
        新对话
      </Button>

      <button type="button" className={styles.railItem} onClick={props.onOpenAiProducts}>
        <RobotOutlined />
        <span>AI 产品</span>
        <Tag variant="filled" className={styles.comingTag}>
          敬请期待
        </Tag>
      </button>

      <div className={styles.sectionHead}>
        <span>
          对话
          <span className={styles.count}>{props.sessions.length}</span>
        </span>
        <Space size={0}>
          <Tooltip title="刷新">
            <Button
              type="text"
              size="small"
              icon={<ReloadOutlined />}
              loading={props.loading}
              onClick={props.onRefresh}
              aria-label="刷新会话"
            />
          </Tooltip>
          <Popover
            content={menu}
            trigger="click"
            open={props.viewMenuOpen}
            onOpenChange={props.onViewMenuOpen}
            placement="bottomRight"
          >
            <Button type="text" size="small" icon={<SettingOutlined />} aria-label="会话设置" />
          </Popover>
        </Space>
      </div>

      <div className={styles.sessionScroll}>
        {props.sessions.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="还没有会话"
            style={{ marginTop: 32 }}
          />
        ) : (
          props.groups.map((group) => (
            <div key={group.key} className={styles.group}>
              {props.view === 'project' && (
                <div className={styles.groupHead}>
                  <Tooltip title={group.path ?? undefined}>
                    <span className={styles.groupLabel}>
                      <FolderOutlined />
                      <span>{group.label}</span>
                    </span>
                  </Tooltip>
                  <span className={styles.groupCount}>{group.sessions.length}</span>
                  {group.projectId !== null && (
                    <Tooltip title="在该项目中新建对话">
                      <Button
                        type="text"
                        size="small"
                        icon={<PlusOutlined />}
                        aria-label={`在 ${group.label} 中新建对话`}
                        onClick={() => props.onNewChatInProject(group.projectId as string)}
                      />
                    </Tooltip>
                  )}
                </div>
              )}
              {group.sessions.map((item) => (
                <div
                  key={item.id}
                  className={
                    item.id === props.selectedId
                      ? `${styles.sessionRow} ${styles.sessionRowActive}`
                      : styles.sessionRow
                  }
                >
                  {props.selectMode && (
                    <Checkbox
                      checked={props.checked.has(item.id)}
                      onChange={(event) => props.onCheck(item.id, event.target.checked)}
                      aria-label={`选择 ${item.title}`}
                    />
                  )}
                  <button
                    type="button"
                    className={styles.sessionButton}
                    onClick={() => props.onSelect(item.id)}
                    title={item.title}
                  >
                    <span className={styles.sessionTitle}>{item.title}</span>
                    <span className={styles.sessionTime}>{timeLabel(item.updatedAt)}</span>
                  </button>
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      {props.selectMode && (
        <div className={styles.batchBar}>
          <div className={styles.batchInfo}>
            已选 {props.checked.size} 项
            <Button type="link" size="small" onClick={props.onSelectAll}>
              {props.checked.size === props.sessions.length ? '取消全选' : '全选'}
            </Button>
          </div>
          <Space size={4}>
            <Button size="small" onClick={props.onToggleSelectMode}>
              完成
            </Button>
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              disabled={props.checked.size === 0}
              onClick={props.onDeleteChecked}
            >
              删除
            </Button>
          </Space>
        </div>
      )}

      <div className={styles.sidebarFoot}>
        <button type="button" className={styles.userRow} onClick={props.onOpenAccount}>
          <Avatar size={30} icon={<UserOutlined />} />
          <span className={styles.userText}>
            <span className={styles.userName}>{props.accountName}</span>
            <span className={styles.userEmail}>{props.email}</span>
          </span>
        </button>
        <Tooltip title="设置">
          <Button
            type="text"
            icon={<SettingOutlined />}
            aria-label="设置"
            onClick={props.onOpenSettings}
          />
        </Tooltip>
      </div>
    </div>
  )
}

function Inspector(props: {
  session: SessionItem | null
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onConfig(): void
  onArchive(): void
  onDelete(): void
  onCopy(): void
  onNewChat(): void
}): ReactElement {
  if (props.session === null) {
    return (
      <div className={styles.inspector}>
        <div className={styles.inspectorHead}>会话属性</div>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="选择一个会话查看属性"
          style={{ marginTop: 48 }}
        />
        <Button block icon={<PlusOutlined />} onClick={props.onNewChat}>
          新对话
        </Button>
      </div>
    )
  }

  const session = props.session
  const project = props.projects.find((item) => item.id === session.projectId)
  const members = (props.detail?.agentIds ?? [])
    .map((id) => props.agents.find((agent) => agent.id === id))
    .filter((agent): agent is AgentItem => agent !== undefined)

  return (
    <div className={styles.inspector}>
      <div className={styles.inspectorHead}>
        <span>会话属性</span>
        <Tag color={session.status === 'active' ? 'success' : undefined} variant="filled">
          {session.status === 'active' ? '进行中' : '已归档'}
        </Tag>
      </div>

      <section className={styles.inspectorSection}>
        <div className={styles.inspectorTitle}>{session.title}</div>
        <button type="button" className={styles.idRow} onClick={props.onCopy}>
          <Typography.Text code ellipsis>
            {session.id}
          </Typography.Text>
          <CopyOutlined />
        </button>
      </section>

      <InspectorSection title="项目与目录" icon={<FolderOutlined />}>
        <InfoRow label="项目" value={project?.name ?? '未归项目'} />
        <InfoRow label="项目目录" value={project?.path ?? '—'} code />
        <InfoRow label="工作目录" value={session.workspaceDir ?? '跟随默认目录'} code />
      </InspectorSection>

      <InspectorSection title="模型" icon={<ApiOutlined />}>
        <InfoRow label="供应商" value={session.providerKind ?? '跟随默认'} />
        <InfoRow label="模型" value={session.model ?? '跟随默认'} code />
      </InspectorSection>

      <InspectorSection title="成员" icon={<UserOutlined />}>
        {members.length === 0 ? (
          <Typography.Text type="secondary">未指定成员</Typography.Text>
        ) : (
          <Space wrap size={[6, 6]}>
            {members.map((agent) => (
              <Tag key={agent.id} variant="filled">
                {agent.name}
              </Tag>
            ))}
          </Space>
        )}
      </InspectorSection>

      <InspectorSection title="附件" icon={<MessageOutlined />}>
        {props.detail === null || props.detail.attachments.length === 0 ? (
          <Typography.Text type="secondary">暂无附件</Typography.Text>
        ) : (
          <ul className={styles.attachmentList}>
            {props.detail.attachments.map((item) => (
              <li key={item.id}>
                <span>{item.name}</span>
                <span className={styles.attachmentKind}>{KIND_LABELS[item.kind]}</span>
              </li>
            ))}
          </ul>
        )}
      </InspectorSection>

      <section className={styles.inspectorActions}>
        <Button block icon={<SettingOutlined />} onClick={props.onConfig}>
          会话配置
        </Button>
        <Button block icon={<LaptopOutlined />} onClick={props.onArchive}>
          {session.status === 'active' ? '归档会话' : '恢复会话'}
        </Button>
        <Button block danger icon={<DeleteOutlined />} onClick={props.onDelete}>
          删除会话
        </Button>
      </section>

      <div className={styles.inspectorFoot}>
        创建于 {new Date(session.createdAt).toLocaleString('zh-CN')}
        <br />
        更新于 {new Date(session.updatedAt).toLocaleString('zh-CN')}
      </div>
    </div>
  )
}

function InspectorSection(props: {
  title: string
  icon: ReactElement
  children: ReactElement | ReactElement[]
}): ReactElement {
  return (
    <section className={styles.inspectorSection}>
      <div className={styles.inspectorSectionTitle}>
        {props.icon}
        {props.title}
      </div>
      {props.children}
    </section>
  )
}

function InfoRow(props: { label: string; value: string; code?: boolean }): ReactElement {
  return (
    <div className={styles.infoRow}>
      <span className={styles.infoLabel}>{props.label}</span>
      {props.code === true ? (
        <Typography.Text code className={styles.infoValue} ellipsis={{ tooltip: props.value }}>
          {props.value}
        </Typography.Text>
      ) : (
        <span className={styles.infoValue}>{props.value}</span>
      )}
    </div>
  )
}

function SessionConfigDrawer(props: {
  open: boolean
  detail: SessionDetail | null
  projects: ProjectItem[]
  agents: AgentItem[]
  onClose(): void
  onSaved(session: SessionDetail): void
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
