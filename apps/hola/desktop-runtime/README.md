# @colax/desktop-runtime

桌面本地运行时打包时的依赖聚合包：把 DeepSeek Harness 与 Hola 自研插件一起部署到
`apps/hola/src-tauri/resources/runtime`，供 Tauri sidecar 启动本地 SQLite 服务与 Harness Host。
该包自身没有源码或构建产物，只声明运行时依赖。

`apps/hola/scripts/prepare-desktop-runtime.mjs` 在部署后调用
`prune-desktop-runtime.mjs` 精简 P0～P2 内容（开发产物、跨平台残留、本地 SDK 模式未使用的
Office/Web/语音包、Server 重复依赖），并对随包 Node 执行 P3 去符号与 ad-hoc 重签。
排查完整依赖树时可设置 `HOLA_DESKTOP_RUNTIME_KEEP_FULL=1` 跳过 P0～P2 精简。
