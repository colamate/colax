# Hola 桌面端 GitHub 发布

仓库通过 `.github/workflows/desktop-release.yml` 在 GitHub Actions 上构建 Hola 桌面端安装包，并发布到 GitHub Releases：

- 工作流页面：<https://github.com/colamate/colax/actions/workflows/desktop-release.yml>
- 全部版本与下载：<https://github.com/colamate/colax/releases>
- 最新版本下载：<https://github.com/colamate/colax/releases/latest>
- GitHub 仓库：<https://github.com/colamate/colax>

## 构建产物

每个平台同时构建并上传两个版本：

| 版本                  | 说明                                                              | 命令                                             |
| --------------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| Hola 桌面端（统一版） | 云端 MySQL / 本地 SQLite 双模式，内置本地 Server + Harness 运行时 | `pnpm --filter @colax/hola build:desktop`        |
| Hola Online（在线版） | 仅云端模式，不打包本地运行时                                      | `pnpm --filter @colax/hola build:desktop:online` |

平台与包格式：

| Runner           | 目标格式                                   | Tauri 平台配置                      |
| ---------------- | ------------------------------------------ | ----------------------------------- |
| `macos-latest`   | `dmg`（`Hola_*.dmg`、`Hola Online_*.dmg`） | `src-tauri/tauri.macos.conf.json`   |
| `windows-latest` | `nsis`（`*_x64-setup.exe`）                | `src-tauri/tauri.windows.conf.json` |
| `ubuntu-22.04`   | `deb`（`*_amd64.deb`）                     | `src-tauri/tauri.linux.conf.json`   |

构建完成后，`apps/hola/scripts/collect-release-artifacts.mjs` 会把安装包收集到 `release-artifacts/`，并把文件名中的空格替换为 `-`：统一版 `productName` 为 `Hola`，产物保持 `Hola_<version>_...`（如 `Hola_0.73.3_aarch64.dmg`）；在线版 `productName` 为 `Hola Online`，空格转换后为 `Hola-Online_<version>_...`（如 `Hola-Online_0.73.3_aarch64.dmg`）。由于同一平台的第二次 Tauri 构建会清理 `bundle` 子目录，工作流在统一版与在线版构建后各执行一次收集，目录内已有安装包会保留。Release 任务会生成 `SHA256SUMS.txt` 一并上传。

## 发布流程

1. 确认根 `package.json` 版本与各包版本一致（全仓统一版本）。
2. 推送版本标签，工作流校验标签版本必须与根 `package.json` 一致后自动构建并发布正式 Release：

```sh
git tag v0.73.3
git push origin v0.73.3
```

3. 也可以在 GitHub Actions 页面手动触发 `Desktop Release`（`workflow_dispatch`）：
   - `version` 留空时使用根 `package.json` 版本；
   - 手动触发默认创建 **draft** Release（可勾选 `prerelease`），构建产物也会保留在对应 Actions 运行中供先下载验证。

4. Release 完成后，`Desktop Release` 会触发 `Production Smoke` 工作流，自动验证生产在线版与 GitHub Release 桌面版：

```sh
pnpm verify:production:online    # 生产 Hola / API / ucenter 与 OAuth 落地参数
pnpm verify:production:release   # GitHub Release 统一版 + Online 版安装包、SHA256SUMS、macOS 签名与版本号
```

工作流在 macOS runner 上下载 `Hola_<version>_aarch64.dmg` 与 `Hola-Online_<version>_aarch64.dmg`，
校验 `SHA256SUMS.txt`、挂载 DMG 执行 `codesign --verify --deep --strict` 并比对 `CFBundleShortVersionString` 与版本号一致。
本地也可设置 `GH_TOKEN` 后执行上面的命令复现。

## 本地构建验证

```sh
pnpm install
pnpm --filter @colax/hola build:desktop
pnpm --filter @colax/hola collect:desktop-artifacts
pnpm --filter @colax/hola build:desktop:online
pnpm --filter @colax/hola collect:desktop-artifacts
```

说明：

- macOS 包通过 `tauri.macos.conf.json` 的 `bundle.macOS.signingIdentity: "-"` 做 ad-hoc 签名，确保下载的 DMG 内 `.app` 通过 `codesign --verify --deep --strict`（避免 Gatekeeper 报“已损坏，无法打开”）；工作流在打包前后均会校验签名。当前仍未做 macOS 公证/Windows 代码签名，首次打开 ad-hoc 签名应用可能需要在「系统设置 → 隐私与安全性」中放行。
- 官网 `apps/website` 的下载入口指向 GitHub Releases 最新版本页：`https://github.com/colamate/colax/releases/latest`，并在下载区与页脚展示 GitHub 仓库地址。
- 官网部署命令仍为 `pnpm deploy:website`。
- 工作流在 `macos-latest`、`windows-latest`、`ubuntu-22.04` 上运行；各平台使用对应 `tauri.<platform>.conf.json` 决定安装包格式。Linux 仅产出 `.deb`，避免 Ubuntu runner 上 linuxdeploy AppImage 打包失败。
