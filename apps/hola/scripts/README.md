# Hola build scripts

- `prepare-desktop-runtime.mjs`：为统一桌面版准备 `src-tauri/resources/runtime`（Node、Server、Harness/Hola 插件依赖与 DSH profiles）。
- `build-web-online.mjs`：在线版桌面端前端构建入口，注入 `VITE_HOLA_EDITION=online` 与默认云端地址。
- `collect-release-artifacts.mjs`：收集各平台桌面安装包并规范文件名为 `release-artifacts/`，已有同名产物会被覆盖、其他已有产物保留，供 GitHub Actions Release 上传。
- `pnpm-runner.mjs`：跨平台解析 pnpm 可执行入口（含 Windows `pnpm.cmd`），供构建脚本复用。

对应命令（仓库根）：

```sh
pnpm --filter @colax/hola build:desktop        # 统一桌面版（云/本地双模式 + 本地运行时）
pnpm --filter @colax/hola build:desktop:online # 在线版桌面端（仅云端模式）
pnpm --filter @colax/hola collect:desktop-artifacts
```

GitHub Actions 自动构建与发布流程见 `deploy/github-releases.md`。
