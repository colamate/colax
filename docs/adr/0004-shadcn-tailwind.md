# ADR-0004：前端统一 shadcn/ui + Tailwind CSS

- 状态：已采纳
- 日期：2026-12-03
- 取代：Ant Design 6（`apps/hola`、`apps/manager`）

## 背景

v0.4.0 之后，Hola 与管理端都积累了较多 antd 定制：`ConfigProvider` Token、`Space orientation`、
`Modal destroyOnHidden`、`Tag variant` 等。组件库与设计稿的耦合使页面私有样式难以收敛，也让主题
三维（明暗 / 字号 / 密度）同时依赖 antd Token 与 CSS 变量两套系统。

v0.5.0 的需求是前端框架全部改为 **shadcn/ui + Tailwind CSS**，废弃 antd。

## 决策

1. **Tailwind CSS v4 + Vite 插件**：两个应用各自在 `vite.config.ts` 注册 `@tailwindcss/vite`，
   `global.css` 使用 `@import 'tailwindcss'` 与 `@theme inline`。
2. **shadcn/ui 组件按应用复制**：`apps/hola/src/components/ui`、`apps/manager/src/components/ui`。
   不建共享 UI 包，避免跨应用 Tailwind 扫描与版本耦合；组件源码可独立演进。
3. **Base UI + lucide**：交互原语使用 `@base-ui/react`，图标统一 `lucide-react`；禁止再引入
   `antd` / `@ant-design/icons` / `radix-ui`。
4. **语义色映射 CSS 变量**：`--background`、`--foreground`、`--primary`、`--muted`、`--border` 等
   由应用现有主题变量派生；暗色由 `data-hola-theme` / `data-manager-theme` 驱动。
5. **三维主题保留**：
   - 明暗：`data-*-theme` + Tailwind `dark:` 变体；
   - 字号：覆盖 Tailwind `--text-*` token（管理端）；
   - 密度：覆盖 Tailwind v4 的 `--spacing`，统一缩放间距与控件高度。
6. **表单与反馈**：受控组件 + 本地校验；提示用 `sonner`；危险操作统一 `ConfirmDialog`。
7. **组合方式**：Base UI 使用 `render` 属性代替 Radix 的 `asChild`；本项目在触发器封装层保留
   `asChild` 写法并内部转成 `render`，业务代码不需要感知底层原语。

## 影响

- 两个应用的 antd 依赖与 `antd/dist/reset.css` 被移除，首屏 JS/CSS 体积下降。
- 页面布局改为 Tailwind 工具类；自定义 CSS 只保留主题变量、基础样式与滚动条。
- 组件源码进入仓库，升级需要手动同步 shadcn 变更；这是 shadcn 的预期成本。
- 旧 PRD/ADR 中关于 antd Token、`Space orientation` 的描述仅作为历史记录；与本文冲突时以本文为准。
