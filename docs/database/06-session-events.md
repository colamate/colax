# 会话事件模型（`hola_session_events`）

## 1. 基本结构

| 字段         | 说明                                          |
| ------------ | --------------------------------------------- |
| `id`         | 全局自增事件 id，用作历史分页游标（`before`） |
| `session_id` | 所属会话，删除会话时级联删除                  |
| `seq`        | 会话内连续递增序号；`(session_id, seq)` 唯一  |
| `type`       | 事件类型（`chat/*` 或普通事件）               |
| `payload`    | JSON 载荷                                     |
| `created_at` | 毫秒时间戳；工具耗时/轮次统计依赖毫秒精度     |

写入入口：`apps/server/src/servers/widgets/session/session.service.ts` 的 `appendEvent()`（自动分配 `seq`，并更新会话 `updated_at`）。

## 2. `chat/*` 事件类型

| 事件类型           | 写入时机                    | 关键 payload 字段                                                                                       | 历史投影标签                                |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `chat/user`        | 用户发送消息 / 编辑重发分支 | `text`、`attachments?`（`{fileId?, name, kind?, size?}[]`）                                             | `user`                                      |
| `chat/assistant`   | 模型完整回复结束            | `text`、`model?`、`usage?`（`inputTokens/outputTokens/totalTokens/cacheReadTokens?/cacheWriteTokens?`） | `assistant`                                 |
| `chat/reasoning`   | 模型思考内容结束            | `text`                                                                                                  | `reasoning`                                 |
| `chat/tool-call`   | 工具调用开始                | `callId`、`name`、`arguments`（字符串）                                                                 | `tool`（status=running）                    |
| `chat/tool-result` | 工具调用结束                | `callId`、`output`、`isError`                                                                           | 合并到对应 `tool` 消息（status=done/error） |
| `chat/error`       | 回合失败                    | `code`、`message`（中文可行动文案）                                                                     | `error`                                     |
| `chat/stop`        | 用户停止生成                | `reason`（如 `user`）                                                                                   | `stopped`                                   |
| `chat/notice`      | 语义卡片/命令通知           | `notice` 对象，见下方 `kind`                                                                            | `notice`                                    |
| `chat/feedback`    | 用户提交消息反馈            | `messageId?`、`rating`、`category?`、`note?`                                                            | **不进入历史/模型上下文**，只进反馈查询     |

> `chat/feedback` 通过 `chat.feedback.ts` 写入同一事件表，但 `chat.history.ts` 的 `CHAT_EVENT_TYPES` 白名单不包含它，因此不会回放给模型，也不会显示为消息。

## 3. `chat/notice` 的 `kind`

| `kind`         | 含义                                               | 典型字段                                             |
| -------------- | -------------------------------------------------- | ---------------------------------------------------- |
| `command`      | 斜杠命令状态（`/plan`、`/goal`、`/permission` 等） | `title`、`detail`、`status`                          |
| `compaction`   | 上下文压缩                                         | `status`、`title`                                    |
| `approval`     | 工具审批请求/结果                                  | `status`、`title`、`detail`                          |
| `question`     | 代理向用户提问                                     | `status`、`title`、`detail`                          |
| `subagent`     | 子代理启动/结束                                    | `subagentId`、`status`、`title`、`detail`            |
| `skill`        | 技能 Instructions 卡片                             | `title`、`detail`、`instructions`                    |
| `deliverables` | 回合变更/交付文件                                  | `files?`、`delivered?`（`{path, added, removed}[]`） |

`status` 取值：`running` / `done` / `error`。同一条 `command` 的 `running` 与最终状态在历史投影中会合并成一张卡片。

## 4. 历史投影规则

`apps/server/src/servers/widgets/chat/chat.history.ts` → `listChatMessages()`：

1. 只查询 `CHAT_EVENT_TYPES`（不含 `chat/feedback`）且属于当前会话的事件；
2. 按 `id` 倒序多取一条判断 `hasMore`，再反转为正序；
3. `chat/tool-result` 不再单独生成消息，而是匹配最近的同 `callId` 工具调用并补全 `output/isError/status/finishedAt`；
4. `chat/notice` 的 `command` 进行中/完成事件做合并；
5. 分页参数：`before`（事件 id 游标）、`limit`（默认 50、最大 200）。

## 5. 各业务模块读取事件的方式

| 模块                               | 读取事件类型                                                            | 用途                                        |
| ---------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------- |
| `chat.history.ts`                  | `chat/user/assistant/reasoning/tool-call/tool-result/stop/error/notice` | 会话消息历史、刷新恢复                      |
| `chat.export.ts`                   | 上述历史投影                                                            | Markdown/JSON 导出                          |
| `chat.feedback.ts`                 | `chat/feedback`                                                         | 反馈列表/统计                               |
| `chat.jobs.ts`                     | 工具调用/结果中 job/background 相关事件                                 | 会话面板后台任务                            |
| `chat.subagents.ts`                | `chat/notice`（`kind=subagent`）                                        | 子代理状态聚合                              |
| `chat-status.ts`                   | `chat/error/assistant/stop/user/tool-call/tool-result/reasoning`        | 会话运行中/失败状态恢复                     |
| `manager/hola-sessions.service.ts` | `chat/user`、`chat/assistant`                                           | 管理端会话消息数统计、对话预览              |
| `manager/hola-metrics.service.ts`  | 事件时间/类型                                                           | 会话看板时间分桶统计                        |
| `session.service.ts`               | 全部事件类型                                                            | `GET /sessions/:id/events` 轨迹账本原始数据 |

## 6. 与 DSH `dsh_session_events` 的区别

| 对比项   | `hola_session_events`                    | `dsh_session_events`         |
| -------- | ---------------------------------------- | ---------------------------- |
| 归属     | 产品层 Drizzle 表                        | Harness 插件自建表           |
| 主键     | 全局自增 `id` + `(session_id, seq)` 唯一 | `(session_id, seq)` 联合主键 |
| 事件内容 | 产品化事件（聊天帧、通知、反馈等）       | DSH 原始 `SessionEvent` JSON |
| 用户隔离 | 通过所属 `hola_sessions.owner_id`        | 通过 `dsh_sessions.user_id`  |
| D1 支持  | 有                                       | 无                           |
