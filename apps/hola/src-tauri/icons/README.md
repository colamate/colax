# Tauri icons

打包前需要放置 Tauri 2 要求的图标（至少 `icon.png` 1024×1024，以及各平台格式）。
当前只是骨架，`tauri.conf.json` 中 `bundle.active` 为 `false`，不会尝试读取图标。

生成命令（需在具备 Tauri CLI 的环境中执行）：

```sh
pnpm --filter @colax/hola exec tauri icon ./path/to/source.png
```
