# Hola desktop runtime resources

本目录保存桌面端本地模式所需的 profile 模板与说明：

- `profiles/web`：每用户 Harness Web profile 的 patch，按 `STORAGE_DRIVER` 选择 MySQL 或 SQLite 持久化插件，
  并挂载 `hola-brand` / `hola-account` / `hola-host`。
- `profiles/sdk`：内嵌对话使用的 headless SDK profile，同样按 `STORAGE_DRIVER` 选择持久化后端。

打包时由 `apps/hola/scripts/prepare-desktop-runtime.mjs` 将这些 profile 与 `@colax/desktop-runtime`
依赖、Server 生产依赖、当前平台 Node 二进制、`packages/chrome-plugin/webcli`（WebCli_PRO Chrome 扩展、
本地 daemon 与 CLI）一起复制到 `src-tauri/resources/runtime`。Rust
`local_runtime.rs` 以 `COLAX_RUNTIME_ROOT=<resources/runtime>` 启动本地 Server，并把 SQLite 文件与工作区
放在应用数据目录的 `local-data/` 下。
