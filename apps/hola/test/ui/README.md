# Hola UI 自动化（Playwright）

## 怎么跑

```sh
# 1) 依赖与浏览器（首次一次）
pnpm install
pnpm --filter @colax/hola test:ui:install

# 2) 起后端与前端（两个终端）
pnpm dev                                  # Server: http://127.0.0.1:3000
pnpm --filter @colax/hola dev             # Hola:   http://127.0.0.1:5175

# 3) 跑 UI 冒烟
pnpm --filter @colax/hola test:ui
```

自定义地址：`HOLA_URL`（默认 `http://127.0.0.1:5175`）、`HOLA_API_URL`（默认 `http://127.0.0.1:3000`）。

命令行不自动拉起 dev server：5175 常被开发中的进程占用，脚本抢端口会让本地工作区变得不可预期。

## 登录与账号

- 每条用例通过 `POST /auth/register` 创建一次性账号：`ui-<用例>-<时间戳>-<随机>@colax.ui.test`。
- 然后用真实登录表单进入（`#email` / `#password` / 「登录」），Cookie 写在 5175 源上，和真人路径一致。
- 结束时会话通过 `DELETE /sessions/:id` 清理（同时停掉对应运行时）。
- 账号本身没有自助注销接口，只能保留一次性邮箱；这是当前服务端能力边界，不是用例泄漏。

## 用例与验收项

| 用例                       | AC          | 现在                                    |
| -------------------------- | ----------- | --------------------------------------- |
| 空态「配置模型」+ 发送禁用 | AC-01/02/08 | 守门，已通过                            |
| 输入卡项目/模型 chips      | AC-01/02    | 修复前失败（无 chips）                  |
| 会话头只有一个配置入口     | AC-04       | 修复前失败（「配置」+「会话属性」两个） |
| 侧栏无「探索 AI 产品」     | AC-05       | 修复前失败                              |
| 消息「完成 · Xs」          | AC-06       | 修复前失败；用本地 mock 真实跑一轮      |
| 设置预览真实气泡           | AC-07       | 修复前失败（无预览结构）                |

## 实现方需提供的 testid 契约

| testid / 属性                                     | 位置            | 要求                                   |
| ------------------------------------------------- | --------------- | -------------------------------------- |
| `composer-chips`                                  | 输入卡工具栏    | 一行 chips 容器                        |
| `composer-chip-project`                           | 上者内部        | 项目名或「默认工作区」                 |
| `composer-chip-model`                             | 上者内部        | 真实模型名（含推理等级）或「配置模型」 |
| `session-header`                                  | 会话头根节点    | 包裹标题与右侧操作                     |
| `session-config`                                  | 会话头          | 唯一的会话配置入口                     |
| `message-duration`                                | 助手消息状态行  | 文本 `完成 · Xs`；无真实耗时不渲染     |
| `settings-preview`                                | 设置 → 外观主题 | 真实预览容器                           |
| `data-role="assistant"` / `"user"` / `"composer"` | 上者内部        | 三类真实样例                           |

## 已知限制

- 只跑 Chromium；Safari/Firefox/真机仍需手工。
- AC-06 依赖本地 `fixtures/mock-llm.mjs`（OpenAI 兼容、无密钥），不验证真实模型质量。
- 390px（AC-09）暂未纳入自动化，见交付说明里的手工步骤。
