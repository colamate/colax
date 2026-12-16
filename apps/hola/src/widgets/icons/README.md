# Hola 字库（iconfont）

全系统图标在 `apps/hola/src/widgets/icons` 统一管理，调用方不再直引 `lucide-react`
（存量直引逐步迁移，新代码一律走本目录）。

## 用法

```tsx
import { Icon } from '@/widgets/icons'

<Icon name="trash" />                    // 默认 md（18px）
<Icon name="search" size="xs" />          // 小尺寸（13px）
<Icon name="plus" size="inherit" />       // 跟随字号，按钮/菜单内嵌首选
<Icon name="loading" spin />              // 加载态旋转（自动保留减少动态效果下的动画）
<Icon name="provider-deepseek" label="DeepSeek" />  // 需读屏时给无障碍名称
```

## 分类（8 类）

| 分类           | 目录文件             | 说明                                                     |
| -------------- | -------------------- | -------------------------------------------------------- |
| 文件类         | `file-icons.tsx`     | 文档 / 目录 / 附件 / 空状态                              |
| 操作类         | `control-icons.tsx`  | 增删改查 / 选择 / 显隐 / 反馈                            |
| 状态类         | `status-icons.tsx`   | 加载 / 成功 / 失败 / 提示                                |
| 系统标识       | `sys-icons.tsx`      | Hola 品牌（自绘）/ 扩展 / 账号体系                       |
| 供应商         | `provider-icons.tsx` | 模型厂商抽象标识（自绘示意，非官方商标）                 |
| 服务商         | `service-icons.tsx`  | 能力服务：对话 / 图像 / 音频 / 视频 / 向量 / 推理 / 视觉 |
| 导航类（补充） | `nav-icons.tsx`      | 布局开合 / 侧栏入口，只表达“去哪里”                      |
| 工具类（补充） | `tool-icons.tsx`     | AI 工具类别映射，与轨迹口径一致                          |

命名规则：通用图标用短名（`trash`）；供应商 / 服务 / 导航 / 工具类带前缀
（`provider-deepseek`、`service-chat`、`nav-menu`、`tool-code`）。
注册表见 `registry.ts`（`ICONS` / `ICON_CATEGORIES` / `iconCategoryOf`）。

## 规范

- 尺寸只取 `--icon-xs` / `--icon-md`，或 `inherit`（`1em`）；颜色继承 `currentColor`。
- 组件 CSS 禁止裸 `px` 字号/圆角与常驻阴影（`test/unit/ui-tokens.test.ts` 全仓扫描）。
- 新增图标：先在分类文件加组件，再到 `registry.ts` 登记名与分类，最后在
  `test/unit/icons.test.ts` 的 `LEGACY_REQUIRED` 级别补断言。

## 存量迁移（后续步骤，不在本批次改动）

`ChatMessageIcons` 的 `CATEGORY_ICON`、`sidebar-registry` 的菜单图标等，
后续改为从本目录取（`tool-*`、`nav-*`），并删掉业务侧对 `lucide-react` 的直引。
