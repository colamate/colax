# ADR-0001：DeepSeek Harness 集成方式

- 状态：已接受
- 日期：2026-11-20
- 决策者：项目组

## 背景

Hola 需要基于 DeepSeek Harness（DSH）二开，支持 Web 与桌面端。DSH 是基于 Cordis 的「一切皆插件」框架，模型适配器、工具、会话日志、Agent 循环均为可替换插件；上游以 monorepo 形式维护，且仍处于 developer preview，明确声明会有破坏性变更。

## 选项

1. **Fork 上游 monorepo**：直接修改 `deepseek-harness` 源码。
   - 优点：可改内核、调试路径最短。
   - 缺点：约 2.5 万文件；上游快速迭代导致持续 rebase；构建与 CI 成本高。
2. **独立仓库 + 官方 npm 包**（本决策）：依赖 `@deepseek-ai/dsh`、`@deepseek-ai/dsh-web-app`、`@deepseek-ai/dsh-client-*`、`@deepseek-ai/dsh-session-persistence-sqlite` 等，通过 patch overlay 与自研插件扩展。
   - 优点：升级可控、构建轻、边界清晰；插件可独立测试。
   - 缺点：受上游对外暴露的扩展点约束；需要自行组装客户端。
3. **直接用上游 Web UI，后期换皮**：先零定制跑通后端。
   - 优点：风险最低。
   - 缺点：UI 与产品需求差距大，返工不可避免。

## 决策

采用**选项 2**。具体约束：

- 固定 `@deepseek-ai/*` 版本（`0.2.2-rc.5` 系列），禁止自动跨大版本升级；升级需单独 PR 并跑集成 spike。
- 自研插件放在 `apps/hola/harness-plugins/*`，每个插件单一职责，按「Service Definition / Provider / Consumer」拆分。
- 不修改上游包内容；需要改变行为时新增插件或 patch，不 patch 已安装依赖。
- 客户端优先复用 `@deepseek-ai/dsh-client-ui-*`，仅新增业务页面与品牌层。

## 后果

- 正面：仓库保持轻量，可独立发布；上游升级通过版本号与 patch 层隔离。
- 负面：受上游扩展点限制；若 M2 spike 证明自研 Vite 客户端无法被加载，退化为沿用上游构建管线（tsdown），但产品形态不变。
- 后续：若确需修改 Agent 循环内核，再评估将特定包 fork 为 vendored patch（而不是整体 fork）。
