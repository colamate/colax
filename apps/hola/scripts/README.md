# Hola build scripts

- `prepare-desktop-runtime.mjs`：为统一桌面版准备 `src-tauri/resources/runtime`（Node、Server、Harness/Hola 插件依赖与 DSH profiles）。
- `build-web-online.mjs`：在线版桌面端前端构建入口，注入 `VITE_HOLA_EDITION=online` 与默认云端地址。

对应命令（仓库根）：

```sh
pnpm --filter @colax/hola build:desktop        # 统一桌面版（云/本地双模式 + 本地运行时）
pnpm --filter @colax/hola build:desktop:online # 在线版桌面端（仅云端模式）
```
