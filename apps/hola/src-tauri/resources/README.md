# Desktop resources

桌面本地运行时资源由 `apps/hola/scripts/prepare-desktop-runtime.mjs` 在 `tauri build` 前生成到
`resources/runtime/`，并由 `tauri.conf.json` 的 `bundle.resources` 随安装包分发：

- `bin/node`：当前平台 Node 二进制；
- `server/`：Server 生产部署包与 `dist/`；
- `node_modules/`：`@colax/desktop-runtime` 部署出的 Harness 与自研插件；
- `.dsh/profiles/{web,sdk}`：按 `STORAGE_DRIVER` 选择 MySQL/SQLite 持久化后端的 DSH profile。

`resources/runtime/` 为构建生成目录（已 gitignore）；不要在源码中提交生成的运行时文件。Web 目标不读取此目录。
